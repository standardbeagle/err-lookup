import pandas as pd

orders = pd.DataFrame({'id': [1, 2, 3], 'city': ['Oslo', 'Rome', 'Oslo']})
paris = orders[orders['city'] == 'Paris']
print('no orders from Paris' if paris.empty else paris.iloc[0])
