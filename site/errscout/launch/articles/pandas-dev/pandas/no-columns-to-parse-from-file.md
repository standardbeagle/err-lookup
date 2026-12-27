Look at what pandas was given before you change any options. For a path, `os.path.getsize(path)` tells you if the file is empty. For an open file, `f.tell()` tells you where it stands, and `f.seek(0)` takes it back to the start.

## It isn't the separator

A wrong `sep` is a common guess, but any line with text in it makes at least one column, so pandas would hand you a frame with a single wide column and no error.

When you loop over a folder, catch `pd.errors.EmptyDataError` for each file and print the file's name, so one empty file doesn't end the whole job and you still hear about it.

`read_sas` uses the same message for a SAS file that has no columns in it.
