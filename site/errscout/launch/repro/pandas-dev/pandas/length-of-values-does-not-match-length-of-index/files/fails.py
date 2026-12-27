import pandas as pd

df = pd.DataFrame({'city': ['Oslo', 'Rome', 'Oslo']})
df['cities'] = df['city'].unique()
