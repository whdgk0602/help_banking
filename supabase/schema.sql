-- 부탁 뱅킹 저장소. Supabase의 SQL Editor에 전체를 붙여넣고 한 번 실행한다.
-- 여러 번 실행해도 이미 있는 표와 내용은 그대로 둔다.

create table if not exists public.families (
  id uuid primary key,
  code text unique check (code ~ '^[0-9]{6}$'),
  code_expires_at timestamptz,
  paired boolean not null default false,
  practice boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  token_hash text primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  role text not null check (role in ('mother', 'daughter')),
  created_at timestamptz not null default now()
);
create index if not exists members_family on public.members (family_id);

create table if not exists public.requests (
  id uuid primary key,
  seq bigint generated always as identity,
  family_id uuid not null references public.families (id) on delete cascade,
  version integer not null check (version > 0),
  original_text text not null,
  spoken_text text not null,
  recipient text,
  -- 연습용이므로 진짜 은행 이름은 저장되지 않는다.
  bank text check (bank = '가상은행'),
  account text,
  amount bigint check (amount > 0),
  concerns jsonb not null default '[]',
  daughter_note text,
  asked jsonb,
  status text not null check (
    status in ('draft', 'requested', 'prepared', 'declined', 'approved', 'rejected', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  -- 빈칸이 있으면 준비 완료나 승인이 될 수 없다.
  constraint no_blank_when_prepared check (
    status not in ('prepared', 'approved')
    or (recipient is not null and bank is not null and account is not null and amount is not null)
  )
);
create index if not exists requests_family on public.requests (family_id, seq desc);

-- 가족 번호를 넣어본 기록. 접속 주소는 해시로만 남기고 하루가 지나면 지운다.
create table if not exists public.join_attempts (
  id bigint generated always as identity primary key,
  source text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists join_attempts_source on public.join_attempts (source, attempted_at);

-- 폰은 이 표들을 직접 읽거나 쓸 수 없다. 우리 서버(secret 키)만 쓸 수 있다.
alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.requests enable row level security;
alter table public.join_attempts enable row level security;
revoke all on public.families, public.members, public.requests, public.join_attempts from anon, authenticated;
grant select, insert, update, delete on public.families, public.members, public.requests, public.join_attempts to service_role;
