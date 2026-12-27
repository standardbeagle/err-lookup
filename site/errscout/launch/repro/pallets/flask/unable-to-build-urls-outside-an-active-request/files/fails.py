from flask import Flask, url_for

app = Flask(__name__)
app.add_url_rule('/u/<int:id>', 'user')

with app.app_context():
    print(url_for('user', id=1))
