# FedoraPlaybook

A living, interactive after-install cheat sheet for Fedora Linux. Browse 60+ steps covering everything from speeding up DNF and installing X11 to setting up development tools (Git, Node.js, PHP, Flutter, Android Studio, Rust, Go, Rails, etc.), media players, and hardware fixes.

**Visit the live site:** [https://electrodragon.github.io/FedoraPlaybook/](https://electrodragon.github.io/FedoraPlaybook/)

## Features

- Dark-mode, searchable playbook viewer with scroll-spy sidebar navigation
- Copy-to-clipboard on all commands and editor snippets
- Editor name swapping (nano / vi / vim) across all commands
- Rich item types: text, comment, command, editor files, callouts, links, video, image, gallery, and groups
- Full admin panel for CRUD management of steps

## Usage

### Browse the Playbook

Open `index.html` in a browser, or serve it with any static file server.

### Run the Admin Server

```bash
npm install
node server.js
```

Then visit:

| Page | URL |
|---|---|
| Playbook viewer | http://localhost:3000/ |
| Admin panel | http://localhost:3000/admin.html |
| REST API | http://localhost:3000/api/steps |

#### Altering Steps via the Admin Panel

1. Clone the project and run `node server.js`
2. Visit the `/admin` route in your browser
3. Modify, add, remove, or reorder entries using the drag-and-drop interface
4. Click the **Save** button — it persists to `steps.json` and exports to `steps-data.js`
5. Done!

The playbook viewer consumes `steps-data.js`, so after saving, simply refresh the playbook page to see your changes.

### Data

Steps are stored in `steps.json`. The frontend loads from `steps-data.js` (auto-exported), so the playbook works as a static site without a running backend.

## License

MIT
