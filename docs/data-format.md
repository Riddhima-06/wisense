# WiSense CSI Dataset Format Specification

WiSense uses a pluggable **Dataset Adapter** system (`ml/data_loader/`) so different Wi-Fi sensing datasets can be supported without modifying the frontend or altering incompatible label taxonomies.

## Internal Canonical Tensor Representation

Every adapter parses source files into `CSIDatasetData`:
- `amplitude`: `float32` array of shape `(N, T, S)` where `N` = windows/samples, `T` = time steps per window, `S` = OFDM subcarriers.
- `phase`: Optional `float32` array of shape `(N, T, S)` in radians.
- `labels`: 1D string array of length `N`.
- `subject_ids`: Optional 1D string array of length `N` (enables subject-independent `GroupShuffleSplit`).

## UT-HAR Adapter (`adapter_type="ut_har"`)

Canonical 7 UT-HAR classes (numeric indices `0..6` are automatically mapped):
`0: lie down`, `1: fall`, `2: walk`, `3: pickup`, `4: run`, `5: sit down`, `6: stand up`.

### Supported File Formats

1. **`.npz` (Recommended — loaded strictly with `allow_pickle=False`)**
   - Required amplitude key: one of `amplitude`, `X`, `x`, `csi`, `data`, `arr_0` shaped `(N, T, S)`, `(N, S)`, or `(N, 1, T, S)`.
   - Label key: one of `labels`, `y`, `activities`, `target`, `arr_1` (string or integer `0..6`).
   - Optional keys: `phase` (same shape as amplitude), `subject_ids` / `subjects` (length `N`).

2. **`.csv`**
   - Grouped window format: columns `sample_id` (or `window_id`), optional `t`/`timestamp`, `label`/`activity`, optional `subject_id`, numeric amplitude columns (`sub_0..sub_k`), and optional `phase_*` columns.
   - Flat stream format: continuous rows of subcarrier amplitudes + `label` column; automatically segmented into fixed windows (250 steps for full UT-HAR streams, or adaptive smaller windows for compact files).

3. **`.npy` (loaded strictly with `allow_pickle=False`)**
   - Raw 2D `(N, S)` or 3D `(N, T, S)` numeric array. Marked as `unlabeled` for signal inspection and unsupervised preprocessing.

## Upload Security Rules

- Only `.csv`, `.npz`, and `.npy` files are accepted.
- Maximum file size is enforced via `MAX_UPLOAD_MB` (default 100 MB).
- Uploaded files are **never executed** and `.npy`/`.npz` files are strictly loaded with `allow_pickle=False`.

## Future Dataset Adapters (Kept Separate)

- `wifi_wild`: Multi-environment MIMO CSI with `environment_id` and `subject_id`.
- `widar_3`: 6-receiver Body-Coordinate Velocity Profile (BVP) and gesture taxonomy.
- `wiar`: 16-activity 30-subcarrier taxonomy.
