import numpy as np, pandas as pd
from data import VARS

H = 120                       # forecast horizon (minutes)
FFILL_MIN = 10                # carry a reading forward at most 10 min (collector saves CHANGED readings only; real gaps are longer)
VALID_HOURS = (9, 14)         # inputs only valid 09:00-14:00 Asia/Manila
FEATS = ['DO_sm', 'pH', 'Temp', 'NTU', 'TDS', 'hour', 'dDO15', 'dT15']

def day_pairs(df, horizon=H, valid_hours=VALID_HOURS):
    """One row per minute t with features at t and DO(t+horizon) as target. Missing minutes are forward-filled,
    which matches how the live route treats unchanged readings."""
    g = df.set_index('ts')[VARS].resample('1min').mean().ffill(limit=FFILL_MIN)
    f = g.copy()
    f['hour'] = f.index.hour + f.index.minute / 60
    f['DO_sm'] = f['DO'].rolling(5, min_periods=3).mean()
    f['dDO15'] = f['DO_sm'] - f['DO_sm'].shift(15)
    f['dT15'] = f['Temp'] - f['Temp'].shift(15)
    f['target'] = f['DO'].shift(-horizon)
    f['day'] = df['day'].iloc[0]
    f = f[(f.hour >= valid_hours[0]) & (f.hour <= valid_hours[1])]
    return f.dropna(subset=FEATS + ['target'])

def all_pairs(days, horizon=H, valid_hours=VALID_HOURS):
    return pd.concat([day_pairs(d, horizon=horizon, valid_hours=valid_hours) for d in days])
