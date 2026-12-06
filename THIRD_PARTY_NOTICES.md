# Third-Party Notices

`dsh-pa` builds on and incorporates the following open-source projects and runtime platforms. Each component remains subject to its respective license.

---

## Bundled & Runtime Dependencies

| Project | Version | License | Usage in `dsh-pa` |
|---|---|---|---|
| [yaml](https://github.com/eemeli/yaml) | `^2.8.1` | ISC | Parsing and serializing Cordis / profile YAML configurations |

## Vendored Open-Source Components

| Project | License | Location | Usage in `dsh-pa` |
|---|---|---|---|
| **DeepSeek Harness Composer Controls** (ModelSelect, PermissionSelect, Attachment UI) | MIT (Copyright © 2026 DeepSeek) | `plugins/pa-desktop-ui/vendor/dsh-composer/`, `plugins/pa-desktop-ui/licenses/DSH-COMPOSER-MIT.txt` | Native-aligned composer controls embedded in `pa-desktop-ui` |
| **[Phosphor Icons](https://phosphoricons.com/)** | MIT (Copyright © 2023 Phosphor Icons) | `plugins/pa-desktop-ui/licenses/Phosphor-MIT.txt` | Monoline SVG iconography across the Desktop UI |

## Runtime Host & Ecosystem Dependencies (Not Bundled)

| Project | License | Role |
|---|---|---|
| **DeepSeek Harness (`dsh-base` / Desktop)** | MIT / Upstream DeepSeek License (`plugins/pa-desktop-ui/licenses/deepseek.txt`) | Host application, Cordis plugin runtime, model providers, and tool execution sandbox |
| **@deepseek-ai/schemastery** (`~3.19.0`, peer dependency) | MIT | Configuration schema definitions |
| **[Node.js](https://nodejs.org/)** (`>= 22.13.0`) | MIT | JavaScript runtime, built-in `node:sqlite`, `node:http`, and `node:test` |

---

Full copies of upstream MIT license texts for vendored UI assets are preserved in [`plugins/pa-desktop-ui/licenses/`](./plugins/pa-desktop-ui/licenses/).
