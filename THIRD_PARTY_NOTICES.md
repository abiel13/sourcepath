# Third-party notices

Sourcepath's original code is distributed under the MIT license in LICENSE.
Dependencies retain their own licenses. npm installs their license files with
the corresponding packages, and Python distributions include their own license
metadata and notices. Redistributors must preserve applicable copyright and
license notices, including notices for bundled native libraries.

The archive does not bundle model weights. The default BAAI
`bge-small-en-v1.5` model card declares MIT licensing. Model files are downloaded
or reused from the local cache during retrieval initialization. Preserve the
upstream license when redistributing the model independently.

The inspector uses system fonts and project-local CSS and SVG markup. Design
reference files and demo recordings are excluded from the npm archive.
Pocket Ledger is a separate application and is excluded from distribution.

The Next.js dependency tree can install Sharp and libvips binaries. libvips
packages declare LGPL-3.0-or-later, and the Sharp platform packages include
additional notices. If redistributing these binaries, retain their licenses
and satisfy the applicable LGPL source and relinking requirements. Development
dependencies also include MPL-2.0 and CC-BY-4.0 data or code. Preserve their
notices and attribution when redistributing them.

Dependency and model references

- [BAAI model card](https://huggingface.co/BAAI/bge-small-en-v1.5)
- [Next.js license](https://github.com/vercel/next.js/blob/canary/license.md)
- [PyTorch license](https://github.com/pytorch/pytorch/blob/main/LICENSE)

Review the installed dependency license files and their transitive notices
before redistributing a bundled application or model image.
