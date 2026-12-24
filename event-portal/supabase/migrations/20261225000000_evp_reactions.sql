-- チャットの♡。1人が1つの投稿に1つだけ付けられる（もう一度押すと取り消し）。
-- 主キーを id にしているのは、(message_id, participant_id) を主キーにすると PostgREST が中間表とみなし、
-- 投稿から投稿者を読む指定があいまいになって、反映前の版のアプリが読めなくなるため。

alter table public.evp_messages add constraint evp_messages_id_event unique (id, event_id);

create table public.evp_reactions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  message_id uuid not null,
  participant_id uuid not null,
  created_at timestamptz not null default now(),
  unique (message_id, participant_id),
  foreign key (message_id, event_id) references public.evp_messages(id, event_id) on delete cascade,
  foreign key (participant_id, event_id) references public.evp_participants(id, event_id) on delete cascade
);
comment on table public.evp_reactions is 'イベントポータル: チャットの投稿に付けた♡';
create index evp_reactions_message on public.evp_reactions(message_id, event_id);
create index evp_reactions_participant on public.evp_reactions(participant_id, event_id);

create trigger evp_reactions_bump after insert or delete on public.evp_reactions
  for each row execute function public.evp_bump_chat();

alter table public.evp_reactions enable row level security;
revoke all on public.evp_reactions from public, anon, authenticated;
grant select, insert, update, delete on public.evp_reactions to service_role;
