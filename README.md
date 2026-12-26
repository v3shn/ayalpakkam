# Ayalpakkam

A neighbour help network for one ward in Kerala. Elderly people living alone press one button each morning to say they are fine. If they do not, the app asks someone to visit. Anyone in the ward can also ask a neighbour for help with medicine, hospital rides, blood, online forms, food or small repairs.

![The front page: a row of houses with lit windows, one of them dark](docs/screenshots/front-page.png)

![Phone screens: before and after the daily check-in, the family view and the request list](docs/screenshots/phone.png)

## What it does

| Who | What they get |
| --- | --- |
| Elderly person | One large check-in button, the screen read aloud, and quick calls to family and the neighbour |
| Family living away | Fourteen days of check-ins, live alerts, and a way to ask for help for a parent |
| Resident or volunteer | Requests nearby on a list or a map, and alerts for the ones that suit them |
| Ward coordinator | Every house in one view, volunteer verification, flood mode, and the matching study |

- **Missed check-ins** go to family first, then the neighbour, then three verified volunteers and the coordinator. Each step is 15 minutes apart, and it stops when someone says they are going.
- **Volunteer matching** scores distance, skill and trust. The coordinator can see every score and why each person was asked.
- **Flood mode** lists who to reach first, with the points behind each place in the list.
- **Four languages:** English, Malayalam, Hindi and Bengali. The coordinator pages are in English and Malayalam.
- **Privacy:** names, phone numbers and exact houses are shown only to the people involved and the coordinator. Family needs a code from the elder.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer. There is no database to install.

```bash
npm install
npm run dev
```

Open http://localhost:5173. The first start adds a sample ward. On the login page, choose a sample person to enter without a password.

Two sample people are timed around the moment the data is created: one still has to check in, and one is late. Before a demo, stop the app and run `npm run seed` to set this up again.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the API and the site, and reloads on changes |
| `npm test` | Runs all tests |
| `npm run build` then `npm start` | Builds the site and serves everything on http://localhost:4000 |
| `npm run seed` | Resets the sample data. It refuses if there are real accounts |
| `npm run simulate` | Compares the matching methods (see [docs/RESEARCH.md](docs/RESEARCH.md)) |
| `npm run setup-ward` | Adds a real ward and its coordinator. Run it alone to see what it needs |

## How it is built

- **Site:** React, React Router, Vite and Leaflet
- **API:** Node.js, Express and Zod
- **Database:** PostgreSQL. By default it runs inside Node with [PGlite](https://pglite.dev), so there is nothing to install. Set `DATABASE_URL` to use a normal PostgreSQL server.

```
client/
  src/components/   shared parts, such as House, Fortnight and Shell
  src/pages/        one file for each screen
  src/i18n/         all text, one file for each language
  src/styles/       tokens.css holds the whole theme
server/
  src/matching.js   volunteer scores
  src/checkins.js   daily check-ins and what happens when one is missed
  src/requests.js   help requests, from asked to done
  src/flood.js      rescue order
  src/simulation.js the matching study
  src/schema.sql    database tables
docs/               abstract, research notes and screenshots
```

### Theme

Every colour, size and space is a variable in [`client/src/styles/tokens.css`](client/src/styles/tokens.css). Yellow is used for a light that is on, and brick red for something that needs attention.

- **Font:** [Anek](https://github.com/EkType/Anek) by Ek Type, a family drawn for all four scripts (SIL Open Font License)
- **Icons:** [Lucide](https://lucide.dev) (ISC License). A test fails if an emoji is added to the app.
- **Map:** [OpenStreetMap](https://www.openstreetmap.org/copyright). Its free map tiles suit a demo or a small ward. Read the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) before wider use.

## Use it for a real ward

1. Copy `.env.example` to `.env`. Set `DATABASE_URL`, and set `DEMO_MODE=false` so the sample logins are off.
2. Add the ward and its coordinator:

   ```bash
   npm run setup-ward -- --ward "Ward 7" --local-body "Name of the panchayat" --district Alappuzha --lat 9.49 --lng 76.33 --name "Coordinator name" --phone 9XXXXXXXXX
   ```

3. Host it on a service that runs Node.js, over HTTPS, with `NODE_ENV=production`. GitHub Pages cannot run it, because it needs a server. If the service puts a proxy in front, set `TRUST_PROXY=1`.

Before real people rely on it:

- Alerts appear only inside the app. Add SMS, WhatsApp or push in [`server/src/notify.js`](server/src/notify.js), or people will miss them.
- There is no password reset yet.
- Ask native speakers to check the translations.
- It holds health and location details, so get consent and follow India's data protection law.

Ayalpakkam is not an emergency service. In danger, call 112, or 108 for an ambulance.

## License

[MIT](LICENSE)
