# Bullet library

`bullets.json` is shared under the Creative Commons Attribution-ShareAlike 4.0 International license
(https://creativecommons.org/licenses/by-sa/4.0/). It is built by `tools/build-bullets.mjs` from:

- ballistics-bullets, https://github.com/krzysztofgw-pl/ballistics-bullets, CC BY-SA 4.0.
  Changes made here: kept maker, name, diameter, weight and ballistic coefficients, and merged into one list.
  That project's own data comes in part from ammolytics/projectiles (MIT, notice below).
- ammolytics/projectiles, https://github.com/ammolytics/projectiles, MIT. Used for Sierra rifle bullets (marked `extra`).

# Factory ammo

`factory.json` is shared under CC BY-SA 4.0, same as above. It comes from Ammo Wiki contributors,
https://github.com/dukechain2333/ammo-wiki, CC BY-SA 4.0. Changes made here: kept only rifle loads whose
speed was confirmed on the maker's page, with a ballistic coefficient the page prints or that reproduces its
downrange speeds within 1%. Where the page differed, its figure is used. Kept only the fields the app shows.

## ammolytics/projectiles license

MIT License

Copyright (c) 2018 ammolytics

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
