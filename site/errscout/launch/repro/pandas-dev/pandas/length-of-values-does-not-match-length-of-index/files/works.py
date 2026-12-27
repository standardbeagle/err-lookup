import pandas as pd

df = pd.DataFrame({'city': ['Oslo', 'Rome', 'Oslo']})
cities = pd.DataFrame({'cities': df['city'].unique()})
print(cities)
