Set `SERVER_NAME` in the app's config. If you want `https` links, set `PREFERRED_URL_SCHEME` to `https` in there too.

Run the code with no `app_context()` at all and Flask stops on a different error first: "Working outside of application context." Once you add `app_context()` to get past that one, you run into this error instead if `SERVER_NAME` is not set.

We also worried that setting `SERVER_NAME` would make the site start refusing requests for other hosts. When we checked on Flask 3.1.3, we sent a request for another host and it still came back with a `200`.

You might reach for `test_request_context()` just to get past the error. It clears the error, sure, and gives you `/u/1`. Even with `_external=True`, though, all it hands back is `http://localhost/u/1`. Neither one does you any good when you are putting a link in an email.

The cause is simple enough once you look at how Flask builds URLs. Inside a request, Flask grabs the host straight off the request. In a script, a CLI command, or a background job, there is no request, so Flask has nowhere to get it from.
