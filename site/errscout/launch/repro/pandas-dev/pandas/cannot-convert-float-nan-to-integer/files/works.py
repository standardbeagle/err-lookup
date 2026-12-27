import pandas as pd

df = pd.DataFrame({'qty': [3, None, 5]})
df['qty'] = df['qty'].astype('Int64')
print(df)
