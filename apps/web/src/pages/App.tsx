import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import CustomerAccount from "./CustomerAccount.js";
import { WorkshopDetails, WorkshopDiscovery } from "./WorkshopDiscovery.js";
import Booking, { MyAppointments } from "./Booking.js";
import AuthPage from "./AuthPage.js";
import { AdminDashboard } from "./Management.js";
import OwnerDashboard from "./OwnerDashboard.js";
import OwnerTools from "./OwnerTools.js";
import CustomerPickup from "./CustomerPickup.js";
import OwnerConfig from "./OwnerConfig.js";
import AdminUsers from "./AdminUsers.js";
import CustomerRepairs from "./CustomerRepairs.js";
import Notifications from "./Notifications.js";

type Health = { status: string; service: string };

export default function App() {
  const location = useLocation();
  const [api, setApi] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    fetch("/health")
      .then((response) => response.ok ? response.json() as Promise<Health> : Promise.reject())
      .then((result) => setApi(result.status === "ok" ? "online" : "offline"))
      .catch(() => setApi("offline"));
  }, []);

  if (location.pathname === "/workshops") return <WorkshopDiscovery />;
  if (location.pathname.startsWith("/workshops/")) return <WorkshopDetails />;
  if (location.pathname === "/account") return <CustomerAccount />;
  if (location.pathname.startsWith("/book/")) return <Booking />;
  if (location.pathname === "/appointments") return <MyAppointments />;
  if (location.pathname === "/repairs") return <CustomerRepairs />;
  if (location.pathname === "/notifications") return <Notifications />;
  if (location.pathname === "/pickup") return <CustomerPickup />;
  if (["/login","/register","/register/workshop"].includes(location.pathname)) return <AuthPage />;
  if (["/owner", "/owner/appointments"].includes(location.pathname)) return <OwnerDashboard />;
  if (["/owner/services","/owner/hours","/owner/technicians"].includes(location.pathname)) return <OwnerConfig />;
  if (location.pathname.startsWith("/owner/")) return <OwnerTools />;
  if (location.pathname === "/admin") return <AdminDashboard />;
  if (location.pathname === "/admin/users") return <AdminUsers />;

  return (
    <main className="shell">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="RepairFlow home">
          <span className="brand-mark">R</span> RepairFlow
        </Link>
        <nav aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#for-workshops">For workshops</a>
          <Link className="login-link" to="/login">Log in</Link>
          <Link className="button button-small" to="/account">My account <span aria-hidden="true">↗</span></Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className={`live-dot ${api === "offline" ? "offline" : ""}`} /> LOCAL REPAIR, MADE SIMPLE <span className="api-state" aria-live="polite">{api === "checking" ? "· CONNECTING" : api === "online" ? "· SERVICE ONLINE" : "· SERVICE OFFLINE"}</span></div>
          <h1>Your car deserves<br />better <span>care.</span></h1>
          <p className="hero-intro">Find trusted workshops, book a time that works, and follow every step of your repair — all in one place.</p>
          <div className="hero-actions">
            <Link className="button" to="/workshops">Find a workshop <span aria-hidden="true">→</span></Link>
            <Link className="text-link" to="/register/workshop">I run a workshop <span aria-hidden="true">↗</span></Link>
          </div>
          <div className="trust-row"><div className="avatar-stack" aria-hidden="true"><i>R</i><i>A</i><i>K</i></div><span><strong>Local care, less guesswork.</strong><br />Your vehicle's next step, made clear.</span></div>
        </div>

        <div className="hero-art" aria-label="RepairFlow appointment preview">
          <div className="art-grid" />
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="sun-disc" />
          <div className="car-shadow" />
          <div className="car">
            <div className="car-window" /><div className="car-glass" />
            <div className="car-body" /><div className="car-front" />
            <div className="wheel wheel-left"><b /></div><div className="wheel wheel-right"><b /></div>
            <div className="headlight" />
          </div>
          <div className="service-tag"><span className="tag-icon">✳</span><span><b>In good hands</b><small>Verified local workshops</small></span><span className="tag-arrow">↗</span></div>
          <div className="appointment-card"><div className="appointment-top"><span className="calendar-icon">▦</span><span>YOUR NEXT VISIT</span><span className="status-pill">READY TO BOOK</span></div><strong>Service, on your schedule.</strong><div className="appointment-bottom"><span>Choose a workshop &amp; time</span><span className="mini-arrow">→</span></div></div>
          <div className="art-caption"><span>01 — BUILT AROUND YOUR DAY</span><span>REPAIR, WITH A PLAN.</span></div>
        </div>
      </section>

      <section className="value-strip" id="how-it-works">
        <div className="value-intro"><span className="section-index">01 / THE BETTER WAY</span><h2>Good service<br />starts with <em>clarity.</em></h2></div>
        <article className="value-item"><span className="value-icon">⌕</span><span className="item-index">01</span><h3>Know your options</h3><p>Explore verified workshops, compare services, and choose the people who feel right for your vehicle.</p></article>
        <article className="value-item"><span className="value-icon">◷</span><span className="item-index">02</span><h3>Book your way</h3><p>Find an available appointment. Some workshops can also help collect your vehicle when you need it.</p></article>
        <article className="value-item"><span className="value-icon">↗</span><span className="item-index">03</span><h3>Stay in the loop</h3><p>Follow your repair as it moves through inspection, service, and ready for pickup.</p></article>
      </section>

      <section className="workshop-callout" id="for-workshops"><div><span className="section-index">FOR LOCAL WORKSHOPS</span><h2>Run a smoother shop.</h2><p>Appointments, repair queues and optional vehicle pickup — together in one clear workspace.</p></div><Link className="button button-light" to="/register/workshop">Explore the workshop dashboard <span aria-hidden="true">→</span></Link></section>
      <footer><Link className="brand footer-brand" to="/"> <span className="brand-mark">R</span> RepairFlow</Link><span>Better care for the road ahead.</span><span>Local workshops · Clear next steps</span></footer>
    </main>
  );
}
