"use client";

import { useEffect } from "react";
import { keepStaffSignedIn } from "@/actions/salesmanHomeActions";

const KEY = "jp-staff-signin-refreshed";

// Once a day, quietly renews the sign-in cookie so the app never logs the
// salesman out on its own.
export function StaySignedIn() {
  useEffect(() => {
    let last = 0;
    try {
      last = Number(localStorage.getItem(KEY) ?? 0);
    } catch {}
    if (Date.now() - last < 86_400_000) return;
    keepStaffSignedIn()
      .then(() => {
        try {
          localStorage.setItem(KEY, String(Date.now()));
        } catch {}
      })
      .catch(() => {});
  }, []);
  return null;
}
