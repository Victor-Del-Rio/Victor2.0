# Victor Del Rio - Personal Website

A modern, responsive personal portfolio website built with React, TypeScript, and Material-UI (MUI). This website showcases my professional experience, projects, and provides a way for potential clients and employers to get in touch.

## 🚀 Tech Stack

- **Frontend**: React 18 with TypeScript
- **Styling**: Material-UI (MUI) v5
- **Routing**: React Router v6
- **Build Tool**: Create React App
- **Deployment**: AWS Amplify (configured)

## 📁 Project Structure

```
src/
  components/
    NavBar.tsx        # Responsive navigation component
    Footer.tsx        # Footer with social links
    ProjectCard.tsx   # Reusable project display component
  pages/
    Home.tsx          # Landing page with introduction
    About.tsx         # Bio, skills, and resume download
    Projects.tsx      # Portfolio projects showcase
    Contact.tsx       # Contact form with validation
  App.tsx             # Main app component with routing
  index.tsx           # Application entry point
```

## 🛠 Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone <your-repository-url>
cd personal-website
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm start
```

The application will open at `http://localhost:3000`.

## 🎨 Features

### ✅ Completed Features

- **Responsive Design**: Works seamlessly on desktop, tablet, and mobile devices
- **Modern UI**: Clean, professional design using Material-UI components
- **Navigation**: Persistent header with smooth navigation between sections
- **Home Page**: Engaging landing page with introduction and call-to-action
- **About Page**: Professional bio, skills showcase, and resume download functionality
- **Projects Page**: Grid layout showcasing portfolio projects with links
- **Contact Page**: Functional contact form with validation and console logging
- **Footer**: Professional footer with social media links

### 🎯 Key Components

- **NavBar**: Responsive navigation with mobile hamburger menu
- **ProjectCard**: Reusable component for displaying project information
- **Footer**: Consistent footer across all pages
- **Contact Form**: Form validation with TypeScript interfaces

## 📄 Resume Integration

The website includes a resume download feature that's configured to work with AWS S3:

1. Upload your resume PDF to an S3 bucket
2. Make the bucket publicly accessible
3. Update the S3 URL in `src/pages/About.tsx`:
   ```typescript
   const resumeUrl = 'https://your-s3-bucket.s3.amazonaws.com/your-resume.pdf';
   ```

## 🚀 Deployment

### AWS Amplify Setup

1. **Connect to Git Repository**:
   - Go to AWS Amplify Console
   - Choose "New app" > "Host web app"
   - Connect your Git repository

2. **Build Settings**:
   The project uses standard Create React App build commands:
   ```yaml
   version: 1
   frontend:
     phases:
       preBuild:
         commands:
           - npm ci
       build:
         commands:
           - npm run build
     artifacts:
       baseDirectory: build
       files:
         - '**/*'
     cache:
       paths:
         - node_modules/**/*
   ```

3. **Environment Variables** (if needed):
   - No environment variables required for basic setup
   - Add any API keys or external service URLs as needed

### Manual Build

For other hosting platforms:

```bash
# Build for production
npm run build

# The build folder contains the production-ready files
```

## 🎨 Customization

### Personal Information

Update the following files with your information:

1. **NavBar.tsx**: Change "Victor Del Rio" to your name
2. **About.tsx**: Update bio, skills, and resume URL
3. **Projects.tsx**: Replace with your actual projects
4. **Contact.tsx**: Update contact information
5. **Footer.tsx**: Update social media links

### Styling

The website uses a custom MUI theme defined in `App.tsx`. Modify the theme object to customize:

- Colors (primary, secondary)
- Typography
- Spacing
- Component overrides

### Adding New Pages

1. Create a new component in `src/pages/`
2. Add the route in `App.tsx`
3. Update navigation in `NavBar.tsx`

## 📋 Available Scripts

- `npm start`: Runs the development server
- `npm run build`: Builds the app for production
- `npm test`: Runs the test suite
- `npm run eject`: Ejects from Create React App (not recommended)

## 🐛 Development Notes

### Contact Form

The contact form currently logs submissions to the browser console. To integrate with a backend service:

1. Replace the console.log in `Contact.tsx` with an API call
2. Add error handling for network requests
3. Consider using services like Netlify Forms, Formspree, or AWS SES

### Performance

- All components are functional components using React Hooks
- Material-UI provides built-in performance optimizations
- Consider implementing React.memo() for frequently re-rendering components

## 📱 Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## 🤝 Contributing

This is a personal portfolio website, but suggestions and improvements are welcome!

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

Built with ❤️ using React, TypeScript, and Material-UI

## Moving auction

Run from the repository root with Node 20 or newer.

```powershell
npm.cmd ci
npm.cmd run auction
```

Open [the local auction](http://localhost:3000/auction). The command builds the React site and serves it with the auction API. The server prints a new auctioneer password on startup unless you set `AUCTION_ADMIN_PASSWORD` first. Check **I’m the auctioneer** when joining to use that password. Use separate browser profiles to simulate simultaneous participants. Select **Leave auction** to end your session and join again as a bidder or auctioneer. Leaving preserves any bids you already placed.

### Add items and photos

Create one folder per lot inside the root `auction` directory. Drop the gym photos into `auction/gym_equipment` and put each other lot’s photos in its own sibling folder. Supported extensions are JPG, JPEG, PNG, WebP, GIF, and AVIF. Folders without photos are hidden. Folders and photos are sorted by name, with natural numeric ordering. The catalogue reads photos directly from disk, so adding photos requires no rebuild.

Each folder can include an `item.json` file with a title, a whole-dollar starting price, and an optional description. Without that file, the lot uses the folder name for its title and starts at $1.

```json
{
  "title": "Gym equipment",
  "startingPrice": 25,
  "description": "Dumbbells, rack, and bench sold together."
}
```

### Run the auction

Visitors can browse the catalogue before the sale. Open bidding from the auctioneer controls. The opening bid is the starting price plus the selected increment. Subsequent bids add the selected increment to the current bid. A new high bid clears skips. When every connected bidder skips the current price, the lot closes and the next one opens. Sessions count as connected when they have checked in within 30 seconds. You can also pause bidding or close the current lot manually. Any high bidder wins when a lot closes.

Finalize the list of lots before opening bidding. The server saves sessions, bids, and results in the ignored `.auction-state.json` file. Use **Reset auction** in the auctioneer controls during or after a sale to clear bids and results and return to locked preview. Your photos, prices, and joined sessions are kept. The completed auction shows a reset button by default. The auctioneer can hide it with **Show reset button after auction**. Auctioneer sign-in remains available from the completed page.

The local server binds to localhost by default. Serving the auction to friends on the personal domain requires hosting the Node server with HTTPS and persistent storage for the state file. Use a single server process for each sale.

### Amplify Hosting

The Amplify build uses `.amplify-hosting` for the static React assets and the auction API. Photos and lot metadata come from the same `auction/` folders as the local app. Push photo and price changes to deploy them. Auction state lives in DynamoDB and is separate for `main` and `auction-preview`.

The AWS resources are defined in `hosting/infrastructure.yml` for stack `victor-moving-auction` in `us-east-2`. The Amplify app uses the `WEB_COMPUTE` platform. Attach the production and preview compute roles to their respective branches. Use the build settings in `amplify.yml` and allow the deployment manifest to route the auction API before any SPA catch-all.

Retrieve each auctioneer password from its corresponding Secrets Manager entry using the console. The passwords are generated by AWS and omitted from the deployment artifacts and logs. Use `auction-preview` for rehearsal and open bidding on `main` only when the sale begins.
