# Starter place fixture

Case 30 serves `starter-place.html`, a self-contained placeholder form. It has three disabled inputs and one disabled button. There is no form action or script. The headless test loads the page, attempts to type and submit, and verifies that nothing leaves the page and the fields stay disabled.

Set `SHOKAI_SITE_DIST` to test another local build that provides `starter-place.html` with the same placeholder form. The bundled fixture is the default.
