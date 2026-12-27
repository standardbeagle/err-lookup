import requests

r = requests.get('http://localhost:8080/health')
print(r.status_code, r.text)
