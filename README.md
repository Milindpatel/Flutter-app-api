# Flutter App API

A small REST API (Express + MongoDB) that provides signup, login and a protected endpoint for a Flutter app, using JSON Web Tokens.

![CI](https://github.com/Milindpatel/Flutter-app-api/actions/workflows/ci.yml/badge.svg)

## Endpoints

| Method | Path | Body / headers | Response |
| --- | --- | --- | --- |
| POST | `/api/signup` | `{ "name", "password" }` (password 8+ chars) | `201 { success, msg }` |
| POST | `/api/authenticate` | `{ "name", "password" }` | `{ success, token: "JWT <token>" }` |
| GET | `/api/memberinfo` | `Authorization: JWT <token>` (or `Bearer <token>`) | `{ success, msg }` |

Tokens contain only the user id and name, are signed with HS256 and expire after `JWT_EXPIRES_IN` (default 1 hour). Passwords are hashed with bcrypt.

## Running

Requires Node.js 20+ and MongoDB.

```bash
cp .env.example .env      # set JWT_SECRET (required in production)
npm install
npm start                 # http://localhost:8080
npm test
```

Load the `.env` values into your shell before starting (for example `set -a; source .env; set +a`).

## Calling it from Flutter

```dart
final res = await http.post(Uri.parse('$baseUrl/api/authenticate'),
    headers: {'Content-Type': 'application/json'},
    body: jsonEncode({'name': name, 'password': password}));
final token = jsonDecode(res.body)['token']; // "JWT eyJ..."
final info = await http.get(Uri.parse('$baseUrl/api/memberinfo'),
    headers: {'Authorization': token});
```
