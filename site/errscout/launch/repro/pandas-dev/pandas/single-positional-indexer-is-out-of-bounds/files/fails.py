import pandas as pd

orders = pd.DataFrame({'id': [1, 2, 3], 'city': ['Oslo', 'Rome', 'Oslo']})
paris = orders[orders['city'] == 'Paris']
print(paris.iloc[0])
