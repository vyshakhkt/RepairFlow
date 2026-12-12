import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";

type Notice = { id: string; type: string; title: string; body: string; createdAt: string; readAt: string | null };
export default function Notifications() {
  const [items, setItems] = useState<Notice[]>([]); const [error, setError] = useState("");
  useEffect(() => { api.get<{ notifications: Notice[] }>("/notifications").then((r) => setItems(r.data.notifications)).catch(() => setError("Log in to view your notifications.")); }, []);
  async function markRead(item: Notice) { if (item.readAt) return; try { await api.post(`/notifications/${item.id}/read`); setItems((current) => current.map((n) => n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)); } catch { setError("Could not update this notification. Try again."); } }
  return <main className="app-page"><header className="app-header"><Link className="brand" to="/"><span className="brand-mark">R</span> RepairFlow</Link><nav><Link to="/account">Account</Link><Link to="/appointments">Appointments</Link><Link to="/repairs">Repairs</Link></nav></header><section className="page-heading compact"><span className="section-index">UPDATES</span><h1>Your <em>notifications.</em></h1></section>{error&&<div className="alert">{error} <Link to="/login">Log in</Link></div>}{!error&&items.length===0&&<div className="empty-card">You’re all caught up.</div>}{items.map((item)=><article className={`notification-row ${item.readAt?"read":"unread"}`} key={item.id}><div><b>{item.title}</b><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()} · {item.type.replaceAll("_"," ")}</small></div>{!item.readAt&&<button className="quiet-button" onClick={()=>markRead(item)}>Mark read</button>}</article>)}</main>;
}
