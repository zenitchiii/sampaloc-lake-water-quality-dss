# ml/ — offline training (not used at runtime)

    pip install pandas numpy scikit-learn openpyxl

Retrain for v2 (Dec 11-14 added; Dec 15-17 stay out):

    python train.py --files <feb-workbook.xlsx> <dec-export.xlsx> --through 2026-12-14 --version do-2h-v2 --out ../lib/models/do-model-v2.json

Then change the single import in lib/do-forecast.ts to the v2 JSON. Run this ONCE, before the first live forecast on Dec 15.
Final v3 (all 14 days): same command with --through 2026-12-17 --version do-2h-v3, after the test is scored.

data.py matches columns by name pattern (date/time, pH, DO/oxygen, TDS/conductivity, turbidity/NTU, temp), reads every sheet,
and splits days by Manila date, so the Dec /api/history/export layout does not have to match the Feb workbook.
train.py prints per-day means and warns if TDS differs >2x between days (probe calibration/units mismatch).
FFILL_MIN in features.py and FFILL in lib/do-forecast.ts must stay equal (10).
