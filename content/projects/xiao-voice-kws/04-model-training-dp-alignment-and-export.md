---
title: "04. 1D CNN Training, DP Alignment, Fine-Tuning & Export"
date: 2026-12-02
description: "How KwsCnn is trained in PyTorch (tools/kws.py & tools/train_cnn.py): balanced pre-training with OneCycleLR, self-supervised dynamic-programming alignment on real unlabelled sentences, 50/50 mixed-batch fine-tuning, held-out-text CV, and BatchNorm folding to C++."
tags: [python, pytorch, tinyml, cnn, ml, nrf52840]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# 04. 1D CNN Training, DP Alignment, Fine-Tuning & Export

Before settling on the final two-stage 1D CNN, six candidate approaches were benchmarked on the exact same **74 real spoken prompts** (scored by exact keyword sequence and Levenshtein keyword error rate):

| Approach | Exact Sentence Match | Keyword Error |
|---|---|---|
| `voice_dsp` energy cutter + 29 features | 16% | 65% |
| Sliding windows, same 29 hand-made features | 8% | — |
| Dilated CNN `Splitter` (word boundaries) → old DSP model | 26–32% | 48–56% |
| `scikit-learn` MLP on log-mel (synthetic sentences only) | 46–50% | 35–43% |
| 1D CNN on log-mel (synthetic sentences only) | 42–47% | 33–40% |
| **1D CNN: synthetic pre-training + DP-aligned real fine-tuning** | **81–84%** | **9–11%** |

---

## 1. The `KwsCnn` PyTorch Model (~30k Parameters)

Mel bands (`32`) act as input channels and `Conv1d` slides along **time** (`42` frames = `0.67 s`), downsampling twice with `stride=2` (`42 → 21 → 11` frames) before concatenating temporal mean and max pooling:

```python
def _block(i, o, k=3, stride=1, dil=1):
    return [
        nn.Conv1d(i, o, k, stride=stride, padding=dil * (k // 2), dilation=dil),
        nn.BatchNorm1d(o),
        nn.ReLU(),
    ]

class KwsCnn(nn.Module):
    """Window classifier: (B, 32, 42) log-mel -> 5 class logits. ~30k weights."""
    def __init__(self, c1=32, c2=48, c3=64):
        super().__init__()
        self.net = nn.Sequential(
            *_block(32, c1),
            *_block(c1, c2, stride=2),
            *_block(c2, c3, stride=2),
            *_block(c3, c3),
        )
        self.fc = nn.Linear(2 * c3, 5)  # classes: bg, blue, green, off, on

    def forward(self, x):
        h = self.net(x)
        return self.fc(torch.cat([h.mean(2), h.amax(2)], 1))
```

Why **`mean + max` pooling**? `amax` fires strongly when a keyword appears anywhere inside the 0.67 s window, while `mean` captures sustained spectral energy and helps distinguish short clicks/noise from real words.

---

## 2. Stage 1 — Balanced Synthetic Pre-Training (`Trainer.pretrain`)

In continuous speech, background frames vastly outnumber keyword frames. Instead of uniform sampling (which biases the network toward predicting `bg`), `synth_batch(256)` explicitly samples each batch with fixed class probabilities:

- **`PROBS = [0.30, 0.175, 0.175, 0.175, 0.175]`** (`30%` background/fillers, `17.5%` for each of the 4 keywords).
- **Optimizer & Schedule**: `AdamW(lr=3e-3, weight_decay=1e-3)` + `OneCycleLR(max_lr=6e-3, total_steps=3500)`.
- **Loss**: `cross_entropy(..., label_smoothing=0.05)` to prevent overconfident logits on synthetic boundaries.

```python
def pretrain(self, steps=3500):
    net = KwsCnn()
    opt = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-3, total_steps=steps)
    for st in range(steps):
        net.train()
        X, y = self.synth_batch(256)
        loss = Fn.cross_entropy(net(X), y, label_smoothing=0.05)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    return net.eval()
```

---

## 3. Stage 2 — Self-Supervised Dynamic-Programming Alignment (`align`)

Pre-training on stitched isolated words reaches **42–47%** exact sentence accuracy — good enough to spot *roughly* where keywords occur in real unlabelled sentences, but not yet tuned to real coarticulation and natural pacing.

To fine-tune on real continuous recordings (`dataset_raw/`) **without hand-labelling timestamps**:
1. Run the pre-trained model at `stride = 2` (32 ms) over a real utterance whose prompt text has ordered keywords $w_1, \dots, w_m$ (e.g., `["on", "blue"]`).
2. Use **dynamic programming** (`align(logP, D=6)`) to find strictly ordered window indices $t_1 < t_2 < \dots < t_m$ separated by at least `D = 6` stride-2 steps (`192 ms`) that maximize $\sum_{j=1}^{m} \log P(t_j, w_j)$:

```python
def align(logP, D=3):
    """Keyword positions t_1 < ... < t_m (>= D windows apart) maximising summed log-prob."""
    T, m = logP.shape
    NEG = -1e9
    dp = np.full((m, T), NEG)
    bp = np.zeros((m, T), int)
    dp[0] = logP[:, 0]
    for j in range(1, m):
        best, arg = NEG, 0
        for t in range(T):
            if t - D >= 0 and dp[j - 1][t - D] > best:
                best, arg = dp[j - 1][t - D], t - D
            if best > NEG / 2:
                dp[j][t] = best + logP[t, j]
                bp[j][t] = arg
    t = int(np.argmax(dp[m - 1]))
    pos = [t]
    for j in range(m - 1, 0, -1):
        t = bp[j][t]
        pos.append(t)
    return pos[::-1]
```

3. **Pseudo-label with an ignore buffer (`real_windows`)**:
   - Windows whose center is **`≤ 3` frames** from an aligned keyword center → labelled as that keyword.
   - Windows **`> 14` frames** away from every aligned center → labelled `bg (0)`.
   - Windows in the **`4..14` frame transition zone** → skipped!

---

## 4. Mixed 50/50 Fine-Tuning & Held-Out-Text Cross-Validation

Fine-tuning purely on 74 real sentences risks overfitting; mixing **96 synthetic windows + 96 augmented real windows** (`batch_size = 192`) per step for `700` steps with `AdamW(lr=1e-3, weight_decay=1e-3)` preserves synthetic diversity while adapting to real continuous speech — jumping exact sentence accuracy from **42–47% → 81–84%**:

```python
def finetune(self, net0, utts, steps=700):
    net = copy.deepcopy(net0)
    Xr, yr = self.real_windows(net0, utts)
    byr = [np.where(yr == c)[0] for c in range(len(CLASSES))]
    opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=1e-3)
    for st in range(steps):
        net.train()
        Xs, ys = self.synth_batch(96)
        cs = self.rng.choice(len(CLASSES), 96, p=self.PROBS)
        xr = torch.from_numpy(np.stack([Xr[self.rng.choice(byr[c])] for c in cs]))
        loss = Fn.cross_entropy(
            net(torch.cat([Xs, self.augment(xr)])),
            torch.cat([ys, torch.from_numpy(cs)]),
            label_smoothing=0.05,
        )
        opt.zero_grad(); loss.backward(); opt.step()
    return net.eval(), len(yr)
```

### 5-Fold Cross-Validation by Prompt Text (`cv_by_text`)
To prove the model didn't memorize specific sentences, `pixi run train-cnn --cv` groups all recordings by their **exact prompt string** (`"switch on blue"`, `"turn the green led off"`, etc.) and holds out entire unseen prompt wordings in each of the 5 folds.

---

## 5. Folding BatchNorm & Exporting `common/cnn_params.h`

Before generating the C++ header (`tools/train_cnn.py`), each `BatchNorm1d` layer $(\gamma, \beta, \mu, \sigma^2, \epsilon)$ is folded directly into its preceding `Conv1d` weights and transposed from PyTorch's `(out, in, k)` layout to the firmware's cache-friendly `(out, k, in)` layout:

$$
W_{\text{folded}} = \frac{\gamma}{\sqrt{\sigma^2 + \epsilon}} W, \qquad b_{\text{folded}} = \frac{\gamma (b - \mu)}{\sqrt{\sigma^2 + \epsilon}} + \beta
$$

```python
def folded(conv, bn):
    s = bn.weight / torch.sqrt(bn.running_var + bn.eps)
    w = conv.weight * s.view(-1, 1, 1)
    b = (conv.bias - bn.running_mean) * s + bn.bias
    return w.detach().numpy().transpose(0, 2, 1), b.detach().numpy()  # (out, tap, in)
```

`train_cnn.py` writes `kKwsMean[32]`, `kKwsStd[32]`, `kConv1W..4W`, `kConv1B..4B`, `kFcW`, and `kFcB` as `static const float` arrays (~117 KB of flash) straight into `common/cnn_params.h`, ready for the zero-dependency C++ engine in [Chapter 05](./05-handwritten-cpp-inference-and-parity).
