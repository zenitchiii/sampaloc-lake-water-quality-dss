"""Load Feb workbook and/or Dec /api/history/export workbook into one tidy per-day format.

Output: list of DataFrames [ts (naive Asia/Manila), pH, DO, TDS, NTU, Temp, day (Manila date)].
Column names are matched by pattern, so the exact export layout does not matter.
"""
import re
import numpy as np, pandas as pd

VARS = ['pH', 'DO', 'TDS', 'NTU', 'Temp']
PATTERNS = {   # first match wins; order matters (check 'turbid' before generic 'ph'-like text)
    'ts':   r'date|time|timestamp',
    'DO':   r'dissolv|oxygen|\bdo\b|do[ _(]',
    'pH':   r'^\s*ph\b|\bph\b|ph level',
    'TDS':  r'tds|solids|salinity|conductiv',
    'NTU':  r'turbid|ntu',
    'Temp': r'temp',
}

def _match_columns(cols):
    out, used = {}, set()
    for key in ['ts', 'NTU', 'TDS', 'Temp', 'DO', 'pH']:
        for c in cols:
            if c not in used and re.search(PATTERNS[key], str(c), re.I):
                out[key] = c; used.add(c); break
    missing = [k for k in ['ts', *VARS] if k not in out]
    if missing:
        raise ValueError(f'Could not find columns for {missing}. Got: {list(cols)}')
    return out

def _hampel(s, window='5min', k=6):
    """Time-based spike filter: works for both 16 s regular and changed-only (irregular) data."""
    med = s.rolling(window, center=True, min_periods=3).median()
    mad = (s - med).abs().rolling(window, center=True, min_periods=3).median().clip(lower=1e-6)
    return s.mask((s - med).abs() > k * 1.4826 * mad)

def _clean(df):
    m = _match_columns(df.columns)
    df = df[[m[k] for k in ['ts', *VARS]]].copy(); df.columns = ['ts', *VARS]
    ts = pd.to_datetime(df['ts'], errors='coerce')
    if not pd.api.types.is_datetime64_any_dtype(ts):   # mixed tz offsets -> parse as UTC
        ts = pd.to_datetime(df['ts'], errors='coerce', utc=True)
    if ts.dt.tz is None:                               # naive Excel/string timestamps -> assume Manila
        ts = ts.dt.tz_localize('Asia/Manila')
    df['ts'] = ts.dt.tz_convert('Asia/Manila').dt.tz_localize(None)
    for c in VARS: df[c] = pd.to_numeric(df[c], errors='coerce')
    df = df.dropna(subset=['ts']).sort_values('ts').drop_duplicates('ts').set_index('ts')
    for c in ['pH', 'DO', 'TDS', 'NTU']: df[c] = _hampel(df[c])
    return df.dropna(subset=VARS, how='all').reset_index()

def _read(path):
    p = str(path).lower()
    if p.endswith('.csv'): return [pd.read_csv(path)]
    return list(pd.read_excel(path, sheet_name=None).values())   # every sheet

def load_days(*paths, through=None):
    """Concatenate all sheets of all files, then split into days by Manila date.
    through='YYYY-MM-DD' keeps only days up to and including that date (use to protect the test days)."""
    frames = [_clean(df) for p in paths for df in _read(p)]
    df = pd.concat(frames, ignore_index=True).sort_values('ts')
    df['day'] = df['ts'].dt.strftime('%Y-%m-%d')
    if through: df = df[df['day'] <= through]
    return [g.reset_index(drop=True) for _, g in df.groupby('day')]
