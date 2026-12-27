import requests

token = open('token.txt').read().strip()
headers = {'Authorization': 'Bearer ' + token}
r = requests.Request('GET', 'https://example.com', headers=headers)
print(r.prepare().headers)
