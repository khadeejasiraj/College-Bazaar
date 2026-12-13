# Dataset: `product_prices.csv` (synthetic-v1)

> **SYNTHETIC PROTOTYPE DATA. These are not real market prices and not real
> College Bazaar transactions.** The file is produced by a hand-written
> simulation so the ML pipeline can be built and tested before real
> completed-sale data exists. Do not quote any number from it as a fact
> about the second-hand market.

Regenerate it (deterministic, seed 42):

```bash
.venv/bin/python dataset/generate_dataset.py            # 4000 clean + 40 dirty rows
.venv/bin/python dataset/generate_dataset.py --rows 5000 --out /tmp/other.csv
```

## Columns

| column | type | meaning |
|---|---|---|
| `original_price` | int (INR) | price the item cost when new |
| `product_age_months` | int | months since it was bought (0-60) |
| `condition` | `NEW` / `LIKE_NEW` / `GOOD` / `USED` | |
| `category` | one of the 9 College Bazaar category names | |
| `actual_resale_price` | int (INR) | simulated price it resold for (target) |

## How a row is generated

1. **Category** is drawn with marketplace-like frequencies (textbooks most common).
2. **Original price** is sampled **log-uniformly** inside a category range (cheap items are more common than expensive ones), rounded to Rs 5/10:

   | category | range (INR) | annual depreciation |
   |---|---|---|
   | Textbooks and Notes | 150-1,500 | 15% |
   | Electronics | 500-60,000 | 25% (fastest) |
   | Stationery | 30-800 | 20% |
   | Lab Equipment | 150-3,000 | 12% |
   | Engineering Tools | 200-5,000 | 10% |
   | Furniture | 500-8,000 | 7% (slowest) |
   | Clothing | 200-3,000 | 22% |
   | Sports Equipment | 200-6,000 | 15% |
   | Other | 100-5,000 | 15% |

3. **Condition** is drawn (NEW 12%, LIKE_NEW 28%, GOOD 38%, USED 22%) and gives a multiplier: NEW ~0.88, LIKE_NEW ~0.75, GOOD ~0.60, USED ~0.45 (each +/- a small jitter).
4. **Age** depends on condition so that old NEW items are rare: NEW ~ exponential(mean 4 months), LIKE_NEW ~ exponential(10), GOOD ~ gamma(2, 10), USED ~ 6 + gamma(2, 12); clipped to 0-60.
5. **Resale price** = original x condition multiplier x max((1 - annual rate)^(age/12), 0.08) x lognormal noise (sigma 0.12, ~12%), capped at the original price and rounded to Rs 5 (under Rs 500) or Rs 10.

## Deliberately dirty rows (40)

Appended so that preprocessing has real work to do:

| kind | rows |
|---|---|
| a missing value in one column | 8 |
| exact duplicates of existing rows | 15 |
| negative or zero original/resale price | 6 |
| resale price = 1.6 x original (data-entry error) | 4 |
| absurd values (price 99,999,999; age 9,999 months) | 4 |
| invalid labels (`BROKEN` condition, `Spaceships` category, empty condition) | 3 |

On the committed file `training/preprocess.py` removes 49 rows: 9 missing
(8 + the empty-condition row), 24 duplicates (15 injected + 9 coincidental
identical rows among cheap items), 16 invalid. 3,991 rows remain.

## Replacing it with real data

Export completed College Bazaar transactions from the Node/Prisma side into a CSV
with exactly the same five columns and run
`python training/train_model.py --data path/to/real.csv --dataset-version real-2027-01`.
