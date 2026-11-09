---
paths:
  - "**/app/**/*.py"
  - "**/fastapi/**/*.py"
  - "**/*_api.py"
---
# FastAPI Rules

Use these rules for FastAPI projects alongside the general Python rules.

## Structure

- Put app construction in `create_app()`.
- Keep routers thin; move persistence and business behavior into services or CRUD helpers.
- Keep request schemas, update schemas, and response schemas separate.
- Keep database sessions and auth in dependencies.

## Async

- Use `async def` for endpoints that perform I/O.
- Use async database and HTTP clients from async endpoints.
- Do not call `requests`, sync SQLAlchemy sessions, or blocking file/network operations from async routes.

### VoyageHub exception: database endpoints are plain `def` (owner-approved 2026-11-09)

- The owner develops on Windows 11. psycopg's async API cannot run on Windows' default event loop (`ProactorEventLoop`), so the backend uses psycopg's **sync** pool (`app/db.py`).
- Therefore every endpoint that uses `app.db` (`as_user()`, `as_server()`) is a **plain `def`**. FastAPI runs those in a thread pool, so the event loop is never blocked. This satisfies the intent of the rules above.
- **Do not "fix" these by making them `async def`, or by switching to psycopg's async pool or another async driver, without the owner's approval.** A future session that finds the rule above and this code at odds should follow this exception.
- Still `async def`: endpoints that touch no database, and the app lifespan (which opens and closes the pool with `anyio.to_thread.run_sync`).
- Open question for Phase C/D: how an endpoint that needs both the database and an outside call (AI, weather, FX) is shaped. Decide it per endpoint with the owner; until then do not convert any database code to async.

## Dependency Injection

```python
@router.get("/users/{user_id}")
async def get_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ...
```

Do not create `SessionLocal()` or long-lived clients inside route handlers.

## Schemas

- Never include passwords, password hashes, access tokens, refresh tokens, or internal auth state in response models.
- Use `response_model` on endpoints that return application data.
- Use field constraints instead of hand-written validation when Pydantic can express the rule.

## Security

- Keep CORS origins environment-specific.
- Do not combine wildcard origins with credentialed CORS.
- Validate JWT expiry, issuer, audience, and algorithm.
- Rate-limit auth and write-heavy endpoints.
- Redact credentials, cookies, authorization headers, and tokens from logs.

## Testing

- Override the exact dependency used by `Depends`.
- Clear `app.dependency_overrides` after tests.
- Prefer async test clients for async applications.

See skill: `fastapi-patterns`.
