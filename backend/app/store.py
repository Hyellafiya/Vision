"""Supabase access over PostgREST, Auth and Storage using the service role (server only).
Callers MUST scope user data with user_id; row-level security additionally blocks direct browser access."""
from .config import env, httpx


class StoreError(Exception):
    pass


def _params(filters):
    out = {}
    for column, value in (filters or {}).items():
        op, value = value if isinstance(value, tuple) else ("eq", value)
        if value is None:
            out[column] = "is.null"
        elif op == "in":
            out[column] = "in.(" + ",".join(f'"{v}"' for v in value) + ")"
        else:
            out[column] = f"{op}.{value}"
    return out


class SupabaseStore:
    transport = None

    @property
    def configured(self):
        return bool(env("SUPABASE_URL") and env("SUPABASE_SERVICE_ROLE_KEY"))

    async def _call(self, method, path, **kwargs):
        if not self.configured:
            raise StoreError("Supabase is not configured")
        key = env("SUPABASE_SERVICE_ROLE_KEY")
        headers = {"apikey": key, "authorization": f"Bearer {key}", **kwargs.pop("headers", {})}
        async with httpx.AsyncClient(timeout=30, transport=self.transport) as http:
            response = await http.request(method, env("SUPABASE_URL").rstrip("/") + path, headers=headers, **kwargs)
        if response.status_code >= 400:
            raise StoreError(f"Database request failed (HTTP {response.status_code})")
        return response

    async def select(self, table, filters=None, order=None, limit=200, columns="*"):
        params = {**_params(filters), "select": columns, "limit": str(limit)}
        if order:  # "-created_at" means newest first
            params["order"] = f"{order[1:]}.desc" if order[0] == "-" else f"{order}.asc"
        return (await self._call("GET", f"/rest/v1/{table}", params=params)).json()

    async def one(self, table, filters):
        rows = await self.select(table, filters, limit=1)
        return rows[0] if rows else None

    async def insert(self, table, row, upsert=False, on_conflict=None):
        prefer = "return=representation" + (",resolution=merge-duplicates" if upsert else "")
        response = await self._call("POST", f"/rest/v1/{table}", json=row, headers={"prefer": prefer},
                                    params={"on_conflict": on_conflict} if on_conflict else None)
        rows = response.json()
        return rows if isinstance(row, list) else rows[0]

    async def update(self, table, filters, patch):
        if not filters:
            raise StoreError("Refusing an unfiltered update")
        return (await self._call("PATCH", f"/rest/v1/{table}", params=_params(filters), json=patch,
                                 headers={"prefer": "return=representation"})).json()

    async def delete(self, table, filters):
        if not filters:
            raise StoreError("Refusing an unfiltered delete")
        return (await self._call("DELETE", f"/rest/v1/{table}", params=_params(filters),
                                 headers={"prefer": "return=representation"})).json()

    async def rpc(self, function, args):
        response = await self._call("POST", f"/rest/v1/rpc/{function}", json=args)
        return response.json() if response.content else None

    async def user_from_token(self, token):
        try:
            response = await self._call("GET", "/auth/v1/user", headers={"authorization": f"Bearer {token}"})
        except StoreError:
            return None
        return response.json()

    async def delete_auth_user(self, user_id):
        await self._call("DELETE", f"/auth/v1/admin/users/{user_id}")

    async def upload(self, path, data, mime):
        await self._call("POST", f"/storage/v1/object/v-documents/{path}", content=data,
                         headers={"content-type": mime})

    async def remove_files(self, paths):
        if paths:
            await self._call("DELETE", "/storage/v1/object/v-documents", json={"prefixes": paths})


db = SupabaseStore()
