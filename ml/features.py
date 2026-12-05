import numpy as np, pandas as pd
from data import VARS

H = 120                       # forecast horizon (minutes)
FFILL_MIN = 10                # carry a reading forward at most 10 min (collector saves CHANGED readings only; real gaps are longer)
VALID_HOURS = (9, 14)         # inputs only valid 09:00-14:00 Asia/Manila
FEATS = ['DO_sm', 'pH', 'Temp', 'NTU', 'TDS', 'hour', 'dDO15', 'dT15']

def day_pairs(df):
    """One row per minute t with features at t and DO(t+2h) as target. Missing minutes are forward-filled,
    which matches how the live route treats unchanged readings."""
    g = df.set_index('ts')[VARS].resample('1min').mean().ffill(limit=FFILL_MIN)
    f = g.copy()
    f['hour'] = f.index.hour + f.index.minute / 60
    f['DO_sm'] = f['DO'].rolling(5, min_periods=3).mean()
    f['dDO15'] = f['DO_sm'] - f['DO_sm'].shift(15)
    f['dT15'] = f['Temp'] - f['Temp'].shift(15)
    f['target'] = f['DO'].shift(-H)
    f['day'] = df['day'].iloc[0]
    f = f[(f.hour >= VALID_HOURS[0]) & (f.hour <= VALID_HOURS[1])]
    return f.dropna(subset=FEATS + ['target'])

def all_pairs(days):
    return pd.concat([day_pairs(d) for d in days])
