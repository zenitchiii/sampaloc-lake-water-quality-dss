"""Validate with leave-one-day-out and export a versioned model.

  python train.py --files feb.xlsx dec_export.xlsx --through 2026-12-14 --version do-2h-v2
--through is the hard stop that keeps the Dec 15-17 test days out of model selection AND training.
"""
import argparse, json, sys
import numpy as np, pandas as pd
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import mean_squared_error, mean_absolute_error
from data import load_days, VARS
from features import all_pairs, FEATS, H, VALID_HOURS

CONFIGS = [(a, d) for a in (10, 100, 1000, 3000) for d in (True, False)]   # (ridge alpha, predict change from current DO)

def fit(tr, alpha, delta):
    m = make_pipeline(StandardScaler(), Ridge(alpha=alpha))
    m.fit(tr[FEATS], tr.target - tr.DO_sm if delta else tr.target)
    return m

def predict(m, te, delta):
    p = m.predict(te[FEATS]); return p + te.DO_sm.to_numpy() if delta else p

def lodo(data):
    rows = []
    for alpha, delta in CONFIGS:
        errs = []
        for d in data.day.unique():
            tr, te = data[data.day != d], data[data.day == d]
            p = predict(fit(tr, alpha, delta), te, delta)
            errs.append(pd.DataFrame({'day': d, 'm': np.abs(p - te.target), 'b': np.abs(te.DO_sm - te.target),
                                      'm2': (p - te.target) ** 2, 'b2': (te.DO_sm - te.target) ** 2}))
        e = pd.concat(errs); pd_ = e.groupby('day')[['m', 'b']].mean()
        rows.append(dict(alpha=alpha, delta=delta, mae=e.m.mean(), rmse=e.m2.mean() ** .5,
                         base_mae=e.b.mean(), base_rmse=e.b2.mean() ** .5, wins=int((pd_.m < pd_.b).sum()), days=len(pd_)))
    return pd.DataFrame(rows).sort_values('rmse')

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--files', nargs='+', required=True); ap.add_argument('--through')
    ap.add_argument('--version', required=True); ap.add_argument('--out')
    ap.add_argument('--horizon', type=int, default=H)
    ap.add_argument('--valid-end', type=float, default=None)
    a = ap.parse_args()
    valid_hours = (VALID_HOURS[0], a.valid_end if a.valid_end is not None else max(VALID_HOURS[0], 16.0 - a.horizon / 60.0))

    days = load_days(*a.files, through=a.through)
    print('days loaded:', [(d.day.iloc[0], len(d)) for d in days])
    print(pd.concat(days).groupby('day')[VARS].mean().round(2).to_string())
    tds = pd.concat(days).groupby('day').TDS.mean()
    if tds.max() / max(tds.min(), 1e-9) > 2: print('\nWARNING: daily mean TDS differs >2x between days. Check probe calibration/units before trusting the model.\n')

    data = all_pairs(days, horizon=a.horizon, valid_hours=valid_hours)
    print('pairs per day:', data.groupby('day').size().to_dict(), '| total', len(data))
    res = lodo(data); print(res.round(3).to_string(index=False))
    best = res.iloc[0]
    print(f"\nselected alpha={best.alpha:g} delta={best.delta} | LODO RMSE {best.rmse:.3f} vs persistence {best.base_rmse:.3f} | beats persistence on {best.wins}/{best.days} days")

    X, delta = data[FEATS].to_numpy(), bool(best.delta)
    y = (data.target - data.DO_sm).to_numpy() if delta else data.target.to_numpy()
    sc = StandardScaler().fit(X); m = Ridge(alpha=best.alpha).fit(sc.transform(X), y)
    if not delta: sys.exit('Selected a direct (non-delta) config; do-forecast.ts expects delta. Force delta configs or extend the TS.')
    art = dict(version=a.version, horizonMinutes=a.horizon, validHours=list(valid_hours), features=FEATS,
               mean=sc.mean_.tolist(), scale=sc.scale_.tolist(), coef=m.coef_.tolist(), intercept=float(m.intercept_),
               trainedOn=dict(days=int(data.day.nunique()), pairs=int(len(data)), through=a.through,
                              lodoRMSE=round(float(best.rmse), 3), persistenceRMSE=round(float(best.base_rmse), 3),
                              beatsPersistenceDays=f"{best.wins}/{best.days}"),
               baseline='persistence', note=f'Predicts DO(t+{a.horizon}m) - DO_sm(t); add back DO_sm(t).')
    out = a.out or f'{a.version}.json'
    json.dump(art, open(out, 'w'), indent=2); print('wrote', out)
