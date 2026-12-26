import { Brand, LanguagePicker } from './Shell.jsx';

/** The frame for logging in and joining. */
export default function PublicPage({ children }) {
  return (
    <div className="public">
      <header className="topbar">
        <Brand />
        <div className="topbar-tools"><LanguagePicker /></div>
      </header>
      <main className="public-body">{children}</main>
    </div>
  );
}
