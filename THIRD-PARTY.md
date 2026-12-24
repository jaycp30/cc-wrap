# Other people's software in the Docker image

cc-wrap itself is under the MIT licence. The image also contains the software below, unmodified and under its own licences.

| What | Licence | Where to find it in the image, and the source |
|---|---|---|
| Debian packages, including FFmpeg, x264 and Chromium | GPL, LGPL, BSD and others | `/usr/share/doc/<package>/copyright`. Source: see below. |
| Node.js | MIT, with notices for its parts | `/usr/local/LICENSE`. Source: https://github.com/nodejs/node |
| HyperFrames 0.10.63 | Apache-2.0 | `/usr/share/common-licenses/Apache-2.0`. Source: https://www.npmjs.com/package/hyperframes |
| GSAP 3.15.1, and the copies of GSAP 3.14.2 and 3.15.0 inside HyperFrames | GSAP's own "no charge" licence, which is not open source. Copyright GreenSock, a Webflow product. | https://gsap.com/standard-license |
| puppeteer-core and @puppeteer/browsers | Apache-2.0 | `/usr/share/common-licenses/Apache-2.0`. Source: https://github.com/puppeteer/puppeteer |
| resvg-js 2.6.2 | MPL-2.0 | `/usr/share/common-licenses/MPL-2.0`. Source: https://github.com/yisibl/resvg-js |
| libvips 1.3.5, as packaged for sharp | LGPL-3.0-or-later | `/usr/share/common-licenses/LGPL-3`. Source and build scripts: https://github.com/lovell/sharp-libvips |
| esbuild 0.28.2 | MIT | `/app/video/node_modules/esbuild/LICENSE.md` |
| fontkit, brotli.js and dfa | MIT, by Devon Govett | The MIT text below. Source: https://github.com/foliojs/fontkit, https://github.com/devongovett/brotli.js, https://github.com/devongovett/dfa |
| Three.js and the other npm packages | Mostly MIT, some Apache-2.0, ISC and BSD | A licence file in each package's folder, in `/app/node_modules` and `/app/video/node_modules` |
| Bowlby One, Courier Prime, Big Shoulders, Dela Gothic One, Mochiy Pop One, Cormorant Garamond, IM Fell English SC, Bricolage Grotesque and DM Mono | SIL Open Font License 1.1 | `@expo-google-fonts` in the same folders |

## Source of the Debian packages

Debian publishes the source of every version of every package at https://snapshot.debian.org. This lists the exact
versions in the image, by the name of their source package. If you downloaded the image, use its full name.

```bash
docker run --rm --entrypoint dpkg-query cc-wrap -W -f '${source:Package} ${source:Version}\n'
```

## MIT licence of fontkit, brotli.js and dfa

These three packages come without a licence file, so the text is here. Copyright (c) Devon Govett.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
