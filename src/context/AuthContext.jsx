import { createContext, useContext, useEffect, useMemo, useState } from "react";

const AuthContext = createContext(null);
const AUTH_KEY = "rentledger.auth.user";
const USERS_KEY = "rentledger.auth.users";

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `user-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeEmail(email = "") {
  return String(email).trim().toLowerCase();
}

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function readUsers() {
  const users = readJson(USERS_KEY, []);
  if (!Array.isArray(users)) return [];

  let changed = false;
  const normalizedUsers = users.map((user) => {
    const nextUser = {
      ...user,
      id: user.id || createId(),
      email: normalizeEmail(user.email)
    };

    if (!user.id || user.email !== nextUser.email) changed = true;
    return nextUser;
  });

  if (changed) writeJson(USERS_KEY, normalizedUsers);
  return normalizedUsers;
}

function getMainAdminId(users) {
  return users[0]?.id || null;
}

function toSafeUser(user, users) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isMainAdmin: user.id === getMainAdminId(users)
  };
}

function readStoredUser() {
  const storedUser = readJson(AUTH_KEY, null);
  if (!storedUser?.email) return null;

  const users = readUsers();
  const existingUser = users.find((user) => normalizeEmail(user.email) === normalizeEmail(storedUser.email));

  if (existingUser) {
    const safeUser = toSafeUser(existingUser, users);
    writeJson(AUTH_KEY, safeUser);
    return safeUser;
  }

  const migratedUser = {
    id: storedUser.id || createId(),
    name: storedUser.name || "User",
    email: normalizeEmail(storedUser.email),
    password: storedUser.password || ""
  };

  writeJson(USERS_KEY, [...users, migratedUser]);

  const safeUser = toSafeUser(migratedUser, [...users, migratedUser]);
  writeJson(AUTH_KEY, safeUser);
  return safeUser;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  useEffect(() => {
    if (user) writeJson(AUTH_KEY, user);
    else localStorage.removeItem(AUTH_KEY);
  }, [user]);

  function login(email, password) {
    const users = readUsers();
    const found = users.find(
      (item) => normalizeEmail(item.email) === normalizeEmail(email) && item.password === password
    );

    if (!found) {
      throw new Error("Invalid email or password.");
    }

    setUser(toSafeUser(found, users));
  }

  function signup(name, email, password) {
    const users = readUsers();
    const safeEmail = normalizeEmail(email);
    const exists = users.some((item) => normalizeEmail(item.email) === safeEmail);

    if (exists) {
      throw new Error("An account already exists with this email.");
    }

    const newUser = {
      id: createId(),
      name: String(name || "").trim(),
      email: safeEmail,
      password
    };

    writeJson(USERS_KEY, [...users, newUser]);
    setUser(toSafeUser(newUser, [...users, newUser]));
  }

  function logout() {
    setUser(null);
  }

  const value = useMemo(() => ({ user, userId: user?.id, login, signup, logout }), [user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
