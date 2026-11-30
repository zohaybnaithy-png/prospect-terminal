<!-- Generated: node --import tsx scripts/grade-validate.ts --synthetic (then --null). Fictional data only. -->

# Prospect Grade validation (offline)

Source: SYNTHETIC fictional data, planted signal (not real players). Generated 2026-11-30. Method: docs/GRADE-METHOD.md (D-029); implementation choices §10.
Draft round is not an input (owner decision open). Nothing here is shown on the site.

| Role | Rows | Verdict |
|---|---:|---|
| hitter | 13652 | **no Grade** |
| pitcher | 13955 | **no Grade** |

## Hitters

| # | Criterion | Pass | Detail |
|---|---|---|---|
| 1 | P(MLB) beats baseline (c) on Brier (90% interval > 0) and is calibrated (every decile within ±5 points) | no | A: Δ 0.0198 [0.0142, 0.0257], max gap 14.4; B: Δ 0.0199 [0.0128, 0.0266], max gap 9.6 |
| 2 | Expected value beats baseline (c) on Spearman correlation | yes | A: 0.619 vs 0.552; B: 0.588 vs 0.503 |
| 3 | 80% intervals contain 75–85% of outcomes | yes | A: 82.3%; B: 80.3% |
| 4 | No judged subgroup (≥ 30 rows) off by more than one tier on average | yes | A: worst level aa -0.53; B: worst level single-a -0.29 |

### Split A

Training rows 5416; test rows 1573 (1177 players; 1169 rows of players with training rows dropped); reached MLB 27.2%; 80% interval coverage (randomized PIT) 82.3%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1145 | 0.897 | 14.4 | 0.619 | 1.51 |
| (a) level | 0.1786 | 0.703 | 23.3 | 0.356 | 2.70 |
| (b) level + age | 0.1507 | 0.811 | 16.0 | 0.481 | 2.16 |
| (c) level + age + OPS / K−BB% | 0.1344 | 0.853 | 11.6 | 0.552 | 1.88 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 43% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 157 | 0.4 | 0.0 |
| 2 | 157 | 1.6 | 0.6 |
| 3 | 157 | 3.3 | 1.9 |
| 4 | 158 | 6.0 | 4.4 |
| 5 | 157 | 9.8 | 15.3 |
| 6 | 157 | 15.3 | 14.6 |
| 7 | 158 | 24.8 | 39.2 |
| 8 | 157 | 37.1 | 39.5 |
| 9 | 157 | 56.7 | 68.8 |
| 10 | 158 | 86.2 | 87.3 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 261 | -0.53 |
| level | aaa | 51 | -0.35 |
| level | high-a | 726 | -0.28 |
| level | single-a | 535 | -0.05 |
| age vs level | older than +1 y | 309 | 0.03 |
| age vs level | within ±1 y | 846 | -0.22 |
| age vs level | younger than −1 y | 418 | -0.51 |
| position group | C | 391 | -0.34 |
| position group | DH | 418 | -0.14 |
| position group | IF | 368 | -0.32 |
| position group | OF | 396 | -0.20 |
| bats | L | 489 | -0.13 |
| bats | R | 955 | -0.29 |
| bats | S | 129 | -0.34 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| P(MLB) | ageVsLevel | -1.170 |
| P(MLB) | k | -0.882 |
| P(MLB) | bb | 0.612 |
| P(MLB) | sb | 0.569 |
| P(MLB) | iso | 0.561 |
| value | ageVsLevel | -0.402 |
| value | k | -0.266 |
| P(MLB) | prev:k | -0.240 |

### Split B

Training rows 8158; test rows 1590 (1179 players; 1160 rows of players with training rows dropped); reached MLB 27.4%; 80% interval coverage (randomized PIT) 80.3%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1235 | 0.875 | 9.6 | 0.588 | 1.57 |
| (a) level | 0.1834 | 0.670 | 17.2 | 0.295 | 2.68 |
| (b) level + age | 0.1602 | 0.772 | 10.3 | 0.426 | 2.20 |
| (c) level + age + OPS / K−BB% | 0.1434 | 0.822 | 10.3 | 0.503 | 1.91 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 49% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 159 | 0.5 | 0.6 |
| 2 | 159 | 1.5 | 2.5 |
| 3 | 159 | 3.1 | 2.5 |
| 4 | 159 | 5.6 | 8.2 |
| 5 | 159 | 9.6 | 13.8 |
| 6 | 159 | 16.2 | 25.8 |
| 7 | 159 | 25.5 | 26.4 |
| 8 | 159 | 40.5 | 42.8 |
| 9 | 159 | 63.2 | 66.7 |
| 10 | 159 | 88.3 | 84.9 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 263 | -0.13 |
| level | aaa | 46 | -0.16 |
| level | high-a | 766 | -0.11 |
| level | single-a | 515 | -0.29 |
| age vs level | older than +1 y | 292 | -0.13 |
| age vs level | within ±1 y | 868 | -0.16 |
| age vs level | younger than −1 y | 430 | -0.24 |
| position group | C | 428 | -0.06 |
| position group | DH | 410 | -0.26 |
| position group | IF | 392 | -0.18 |
| position group | OF | 360 | -0.20 |
| bats | L | 469 | -0.11 |
| bats | R | 993 | -0.22 |
| bats | S | 128 | -0.01 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| P(MLB) | ageVsLevel | -1.238 |
| P(MLB) | k | -0.880 |
| P(MLB) | bb | 0.698 |
| P(MLB) | sb | 0.583 |
| P(MLB) | iso | 0.540 |
| value | ageVsLevel | -0.382 |
| value | k | -0.291 |
| P(MLB) | prev:k | -0.261 |

### Incomplete cohorts (2021; P(MLB) within 5 seasons; not judged)

| Model | Brier | AUC |
|---|---:|---:|
| Grade model | 0.1368 | 0.844 |
| (a) level | 0.1822 | 0.674 |
| (b) level + age | 0.1647 | 0.744 |
| (c) level + age + OPS / K−BB% | 0.1508 | 0.800 |

## Pitchers

| # | Criterion | Pass | Detail |
|---|---|---|---|
| 1 | P(MLB) beats baseline (c) on Brier (90% interval > 0) and is calibrated (every decile within ±5 points) | no | A: Δ 0.0066 [0.0019, 0.0113], max gap 8.2; B: Δ 0.0098 [0.0054, 0.0145], max gap 4.3 |
| 2 | Expected value beats baseline (c) on Spearman correlation | yes | A: 0.561 vs 0.529; B: 0.571 vs 0.532 |
| 3 | 80% intervals contain 75–85% of outcomes | yes | A: 79.3%; B: 78.8% |
| 4 | No judged subgroup (≥ 30 rows) off by more than one tier on average | no | A: worst level aaa -1.13; B: worst level aaa -1.64 |

### Split A

Training rows 5485; test rows 1592 (1176 players; 1211 rows of players with training rows dropped); reached MLB 24.4%; 80% interval coverage (randomized PIT) 79.3%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1202 | 0.870 | 8.2 | 0.561 | 1.60 |
| (a) level | 0.1674 | 0.677 | 13.5 | 0.295 | 3.16 |
| (b) level + age | 0.1465 | 0.785 | 11.3 | 0.426 | 2.37 |
| (c) level + age + OPS / K−BB% | 0.1268 | 0.850 | 6.4 | 0.529 | 1.87 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 44% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 159 | 0.5 | 0.6 |
| 2 | 159 | 1.8 | 0.0 |
| 3 | 159 | 3.6 | 3.1 |
| 4 | 159 | 6.0 | 8.8 |
| 5 | 160 | 9.8 | 9.4 |
| 6 | 159 | 15.2 | 19.5 |
| 7 | 159 | 23.4 | 24.5 |
| 8 | 159 | 39.0 | 42.1 |
| 9 | 159 | 60.5 | 58.5 |
| 10 | 160 | 85.0 | 76.9 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 252 | -0.81 |
| level | aaa | 50 | -1.13 |
| level | high-a | 772 | -0.37 |
| level | single-a | 518 | -0.22 |
| age vs level | older than +1 y | 344 | -0.22 |
| age vs level | within ±1 y | 851 | -0.30 |
| age vs level | younger than −1 y | 397 | -0.83 |
| throws | L | 464 | -0.43 |
| throws | R | 1128 | -0.41 |
| usage | reliever-like | 937 | -0.39 |
| usage | starter-like | 655 | -0.46 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| P(MLB) | bb | -1.355 |
| P(MLB) | ageVsLevel | -1.158 |
| P(MLB) | k | 0.806 |
| value | bb | -0.707 |
| P(MLB) | hr | -0.600 |
| value | ageVsLevel | -0.565 |
| P(MLB) | prev:bb | -0.484 |
| value | k | 0.355 |

### Split B

Training rows 8288; test rows 1611 (1196 players; 1262 rows of players with training rows dropped); reached MLB 24.0%; 80% interval coverage (randomized PIT) 78.8%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1122 | 0.878 | 4.3 | 0.571 | 1.46 |
| (a) level | 0.1632 | 0.690 | 16.0 | 0.319 | 2.97 |
| (b) level + age | 0.1409 | 0.802 | 10.2 | 0.452 | 2.24 |
| (c) level + age + OPS / K−BB% | 0.1221 | 0.855 | 7.9 | 0.532 | 1.77 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 51% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 161 | 0.5 | 0.0 |
| 2 | 161 | 1.7 | 1.9 |
| 3 | 161 | 3.4 | 4.3 |
| 4 | 161 | 5.9 | 5.6 |
| 5 | 161 | 9.4 | 11.2 |
| 6 | 161 | 14.1 | 16.8 |
| 7 | 161 | 21.7 | 21.7 |
| 8 | 161 | 34.7 | 36.6 |
| 9 | 161 | 53.4 | 57.8 |
| 10 | 162 | 82.7 | 84.0 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 261 | -1.24 |
| level | aaa | 48 | -1.64 |
| level | high-a | 753 | -0.35 |
| level | single-a | 549 | -0.20 |
| age vs level | older than +1 y | 330 | -0.06 |
| age vs level | within ±1 y | 861 | -0.45 |
| age vs level | younger than −1 y | 420 | -0.89 |
| throws | L | 493 | -0.58 |
| throws | R | 1118 | -0.44 |
| usage | reliever-like | 1000 | -0.45 |
| usage | starter-like | 611 | -0.54 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| P(MLB) | bb | -1.311 |
| P(MLB) | ageVsLevel | -1.153 |
| P(MLB) | k | 0.837 |
| value | bb | -0.646 |
| P(MLB) | hr | -0.603 |
| value | ageVsLevel | -0.521 |
| P(MLB) | prev:bb | -0.453 |
| value | k | 0.332 |

### Incomplete cohorts (2021; P(MLB) within 5 seasons; not judged)

| Model | Brier | AUC |
|---|---:|---:|
| Grade model | 0.1085 | 0.898 |
| (a) level | 0.1780 | 0.663 |
| (b) level + age | 0.1491 | 0.800 |
| (c) level + age + OPS / K−BB% | 0.1213 | 0.874 |


---

# Null check: outcomes independent of the inputs

Source: SYNTHETIC fictional data, outcomes independent of inputs (null) (not real players). Generated 2026-11-30. Method: docs/GRADE-METHOD.md (D-029); implementation choices §10.
Draft round is not an input (owner decision open). Nothing here is shown on the site.

| Role | Rows | Verdict |
|---|---:|---|
| hitter | 13587 | **no Grade** |
| pitcher | 13891 | **no Grade** |

## Hitters

| # | Criterion | Pass | Detail |
|---|---|---|---|
| 1 | P(MLB) beats baseline (c) on Brier (90% interval > 0) and is calibrated (every decile within ±5 points) | no | A: Δ -0.0001 [-0.0011, 0.0010], max gap 7.9; B: Δ -0.0016 [-0.0026, -0.0006], max gap 9.5 |
| 2 | Expected value beats baseline (c) on Spearman correlation | no | A: 0.038 vs -0.029; B: -0.006 vs 0.010 |
| 3 | 80% intervals contain 75–85% of outcomes | yes | A: 81.4%; B: 79.4% |
| 4 | No judged subgroup (≥ 30 rows) off by more than one tier on average | yes | A: worst bats S -0.46; B: worst level aaa -0.89 |

### Split A

Training rows 5393; test rows 1557 (1173 players; 1186 rows of players with training rows dropped); reached MLB 21.3%; 80% interval coverage (randomized PIT) 81.4%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1693 | 0.497 | 7.9 | 0.038 | 3.24 |
| (a) level | 0.1691 | 0.483 | 7.8 | -0.015 | 3.29 |
| (b) level + age | 0.1693 | 0.474 | 11.5 | -0.028 | 3.30 |
| (c) level + age + OPS / K−BB% | 0.1693 | 0.477 | 7.8 | -0.029 | 3.30 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 23% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 155 | 18.6 | 21.3 |
| 2 | 156 | 20.7 | 22.4 |
| 3 | 156 | 21.8 | 15.4 |
| 4 | 155 | 22.7 | 26.5 |
| 5 | 156 | 23.4 | 23.7 |
| 6 | 156 | 24.2 | 23.1 |
| 7 | 155 | 25.0 | 18.1 |
| 8 | 156 | 25.9 | 17.9 |
| 9 | 156 | 27.0 | 22.4 |
| 10 | 156 | 29.1 | 22.4 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 259 | -0.05 |
| level | aaa | 50 | -0.22 |
| level | high-a | 741 | 0.04 |
| level | single-a | 507 | -0.18 |
| age vs level | older than +1 y | 299 | -0.04 |
| age vs level | within ±1 y | 835 | -0.17 |
| age vs level | younger than −1 y | 423 | 0.14 |
| position group | C | 360 | 0.04 |
| position group | DH | 415 | -0.15 |
| position group | IF | 376 | 0.04 |
| position group | OF | 406 | -0.14 |
| bats | L | 478 | -0.11 |
| bats | R | 987 | 0.00 |
| bats | S | 92 | -0.46 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| value | group:OF | 0.185 |
| P(MLB) | level:high-a | 0.094 |
| P(MLB) | bats:S | -0.089 |
| P(MLB) | bats:L | -0.074 |
| value | babip | -0.071 |
| value | k | -0.064 |
| value | level:aaa | -0.064 |
| P(MLB) | prev:levelStep | -0.063 |

### Split B

Training rows 8136; test rows 1557 (1171 players; 1137 rows of players with training rows dropped); reached MLB 22.3%; 80% interval coverage (randomized PIT) 79.4%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1751 | 0.467 | 9.5 | -0.006 | 3.25 |
| (a) level | 0.1735 | 0.495 | 10.8 | -0.008 | 3.25 |
| (b) level + age | 0.1735 | 0.497 | 6.7 | 0.005 | 3.26 |
| (c) level + age + OPS / K−BB% | 0.1736 | 0.495 | 7.6 | 0.010 | 3.26 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 18% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 155 | 18.8 | 23.9 |
| 2 | 156 | 20.5 | 29.5 |
| 3 | 156 | 21.6 | 18.6 |
| 4 | 155 | 22.4 | 25.8 |
| 5 | 156 | 23.1 | 21.8 |
| 6 | 156 | 23.7 | 26.3 |
| 7 | 155 | 24.5 | 20.0 |
| 8 | 156 | 25.2 | 17.3 |
| 9 | 156 | 26.5 | 20.5 |
| 10 | 156 | 28.8 | 19.2 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 255 | -0.22 |
| level | aaa | 44 | -0.89 |
| level | high-a | 723 | -0.11 |
| level | single-a | 535 | -0.24 |
| age vs level | older than +1 y | 291 | -0.41 |
| age vs level | within ±1 y | 817 | -0.16 |
| age vs level | younger than −1 y | 449 | -0.10 |
| position group | C | 378 | -0.37 |
| position group | DH | 393 | -0.10 |
| position group | IF | 400 | -0.30 |
| position group | OF | 386 | 0.00 |
| bats | L | 464 | -0.24 |
| bats | R | 998 | -0.14 |
| bats | S | 95 | -0.55 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| value | group:OF | 0.126 |
| P(MLB) | bb | 0.111 |
| value | babip | -0.097 |
| value | bats:L | 0.059 |
| value | prev:has | 0.058 |
| value | group:C | -0.056 |
| P(MLB) | bats:S | -0.053 |
| value | prev:levelStep | -0.053 |

### Incomplete cohorts (2021; P(MLB) within 5 seasons; not judged)

| Model | Brier | AUC |
|---|---:|---:|
| Grade model | 0.1695 | 0.475 |
| (a) level | 0.1684 | 0.497 |
| (b) level + age | 0.1685 | 0.490 |
| (c) level + age + OPS / K−BB% | 0.1686 | 0.481 |

## Pitchers

| # | Criterion | Pass | Detail |
|---|---|---|---|
| 1 | P(MLB) beats baseline (c) on Brier (90% interval > 0) and is calibrated (every decile within ±5 points) | no | A: Δ -0.0010 [-0.0015, -0.0002], max gap 10.8; B: Δ 0.0003 [-0.0001, 0.0007], max gap 8.0 |
| 2 | Expected value beats baseline (c) on Spearman correlation | no | A: -0.039 vs -0.014; B: 0.030 vs 0.069 |
| 3 | 80% intervals contain 75–85% of outcomes | yes | A: 78.8%; B: 77.8% |
| 4 | No judged subgroup (≥ 30 rows) off by more than one tier on average | yes | A: worst level aaa -0.33; B: worst age vs level younger than −1 y -0.43 |

### Split A

Training rows 5512; test rows 1610 (1191 players; 1135 rows of players with training rows dropped); reached MLB 19.2%; 80% interval coverage (randomized PIT) 78.8%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1570 | 0.474 | 10.8 | -0.039 | 3.31 |
| (a) level | 0.1561 | 0.513 | 9.1 | -0.028 | 3.31 |
| (b) level + age | 0.1561 | 0.507 | 7.4 | -0.036 | 3.32 |
| (c) level + age + OPS / K−BB% | 0.1560 | 0.519 | 6.1 | -0.014 | 3.31 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 25% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 161 | 19.2 | 21.7 |
| 2 | 161 | 20.3 | 21.1 |
| 3 | 161 | 20.9 | 23.0 |
| 4 | 161 | 21.5 | 18.6 |
| 5 | 161 | 22.0 | 20.5 |
| 6 | 161 | 22.6 | 11.8 |
| 7 | 161 | 23.1 | 23.0 |
| 8 | 161 | 23.8 | 15.5 |
| 9 | 161 | 24.5 | 18.6 |
| 10 | 161 | 26.0 | 18.0 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 260 | 0.09 |
| level | aaa | 41 | -0.33 |
| level | high-a | 771 | 0.03 |
| level | single-a | 538 | -0.16 |
| age vs level | older than +1 y | 289 | -0.31 |
| age vs level | within ±1 y | 907 | 0.04 |
| age vs level | younger than −1 y | 414 | 0.00 |
| throws | L | 473 | 0.08 |
| throws | R | 1137 | -0.08 |
| usage | reliever-like | 975 | 0.03 |
| usage | starter-like | 635 | -0.12 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| value | level:aaa | 0.120 |
| P(MLB) | bb | -0.091 |
| value | prev:levelStep | -0.082 |
| value | ageVsLevel | -0.077 |
| value | prev:has | 0.075 |
| value | hr | 0.067 |
| value | level:high-a | 0.067 |
| P(MLB) | k | -0.057 |

### Split B

Training rows 8257; test rows 1595 (1179 players; 1256 rows of players with training rows dropped); reached MLB 22.9%; 80% interval coverage (randomized PIT) 77.8%.

| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |
|---|---:|---:|---:|---:|---:|
| Grade model | 0.1767 | 0.530 | 8.0 | 0.030 | 3.14 |
| (a) level | 0.1768 | 0.523 | 7.6 | 0.042 | 3.14 |
| (b) level + age | 0.1771 | 0.501 | 6.4 | 0.065 | 3.14 |
| (c) level + age + OPS / K−BB% | 0.1770 | 0.513 | 7.3 | 0.069 | 3.14 |

Calibration (Grade model, P(MLB) by decile, points). At this test size a perfectly calibrated model passes the ±5-point check in 28% of simulations (diagnostic, not a criterion):

| Decile | n | Predicted | Observed |
|---:|---:|---:|---:|
| 1 | 159 | 19.0 | 19.5 |
| 2 | 160 | 19.9 | 15.0 |
| 3 | 159 | 20.5 | 24.5 |
| 4 | 160 | 21.0 | 26.3 |
| 5 | 159 | 21.5 | 20.1 |
| 6 | 160 | 22.0 | 30.0 |
| 7 | 159 | 22.4 | 23.3 |
| 8 | 160 | 22.9 | 19.4 |
| 9 | 159 | 23.5 | 27.7 |
| 10 | 160 | 24.5 | 23.8 |

Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):

| Dimension | Group | n | Bias (tiers) |
|---|---|---:|---:|
| level | aa | 261 | -0.42 |
| level | aaa | 47 | -0.18 |
| level | high-a | 749 | -0.21 |
| level | single-a | 538 | -0.13 |
| age vs level | older than +1 y | 275 | 0.00 |
| age vs level | within ±1 y | 887 | -0.18 |
| age vs level | younger than −1 y | 433 | -0.43 |
| throws | L | 455 | -0.24 |
| throws | R | 1140 | -0.21 |
| usage | reliever-like | 957 | -0.16 |
| usage | starter-like | 638 | -0.30 |

Largest standardized inputs:

| Stage | Input | Coefficient |
|---|---|---:|
| value | level:aaa | 0.091 |
| value | ageVsLevel | -0.078 |
| value | level:high-a | 0.077 |
| P(MLB) | level:high-a | -0.056 |
| value | hr | 0.053 |
| value | logSample | 0.051 |
| P(MLB) | k | -0.047 |
| value | babip | -0.047 |

### Incomplete cohorts (2021; P(MLB) within 5 seasons; not judged)

| Model | Brier | AUC |
|---|---:|---:|
| Grade model | 0.1739 | 0.523 |
| (a) level | 0.1736 | 0.535 |
| (b) level + age | 0.1736 | 0.524 |
| (c) level + age + OPS / K−BB% | 0.1739 | 0.521 |

