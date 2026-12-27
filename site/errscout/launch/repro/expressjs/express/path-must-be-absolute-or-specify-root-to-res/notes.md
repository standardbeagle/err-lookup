FIX TERMS: path.join(__dirname; root

THE FIX IN WORDS:
Build the full path: res.sendFile(path.join(__dirname, 'index.html')). Or name the folder: res.sendFile('index.html', { root: __dirname }). __dirname is the folder of the file it is written in, so a server in src/ needs path.join(__dirname, '../index.html').

CAUSE:
cause: Express won't guess which folder a relative path starts from, so 'index.html' and './index.html' both stop here, with a 500
use path.join and not +: __dirname + '/../index.html' answered 403 Forbidden in our run although the file is there, because the path still has .. in it. path.join takes the .. out

STORIES:
- __dirname + 'index.html', slash forgotten, gets past this check and then fails with a 404: ENOENT, stat '/appindex.html'
- '/index.html' counts as absolute, so it looks at the root of the disk. 404
- root doesn't help you climb: '../index.html' with { root: __dirname } gives 403
- res.download('index.html') takes the relative path without complaint
- a file in a folder whose name starts with a dot gives 404 in Express 5.3.0 and 200 in Express 4.22.3. { dotfiles: 'allow' } brings it back
