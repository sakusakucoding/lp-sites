-- ローカル開発用の見本データ（supabase db reset で入る。本番には入れない）
insert into public.evp_events (id, code, title, published, starts_at, ends_at, venue, venue_url, purpose, schedule, notes, photo_url, photo_note, photo_pass) values
  ('11111111-1111-4111-8111-111111111111', 'sample', '冬の交流会（見本）', true, '2027-01-24T13:00+09:00', '2027-01-24T17:00+09:00',
   '見本ビル 3階 会議室A', 'https://maps.google.com/?q=%E6%9D%B1%E4%BA%AC%E9%A7%85',
   E'はじめて会う人どうしが、気軽に話せる場をつくります。\nテーマを決めた少人数のテーブルを3回まわり、最後に全員で感想を持ち寄ります。',
   '[{"time":"12:40","title":"受付","note":""},{"time":"13:00","title":"はじめのあいさつ","note":""},{"time":"13:10","title":"テーブルトーク","note":"30分ずつ3回。席はその場で案内します。"},{"time":"15:00","title":"休憩","note":""},{"time":"15:20","title":"全体で共有","note":""},{"time":"16:30","title":"写真撮影・片付け","note":""}]',
   E'・飲み物は各自でお持ちください。\n・会場内は禁煙です。\n・写真に写りたくない方は、受付でお知らせください。',
   'https://drive.google.com/drive/folders/example', 'ダウンロードした写真を、SNSなどへ無断で転載することはご遠慮ください。', '4649'),
  ('22222222-2222-4222-8222-222222222222', 'sample-draft', '春の勉強会（見本・非公開）', false, null, null, '', null, '', '[]', '', null, '', null);

insert into public.evp_pages (event_id, kind, title, sort, blocks) values
  ('11111111-1111-4111-8111-111111111111', 'custom', '会場への行き方', 5,
   '[{"type":"heading","text":"駅から歩いて5分"},{"type":"text","text":"北口を出て、大通りをまっすぐ進みます。\n1階に花屋のあるビルの3階です。"},{"type":"link","url":"https://maps.google.com/?q=%E6%9D%B1%E4%BA%AC%E9%A7%85","label":"地図アプリで開く"}]');

insert into public.evp_resources (event_id, title, note, url, sort) values
  ('11111111-1111-4111-8111-111111111111', '次回テーマの投票', '当日15時まで', 'https://example.com/vote', 1),
  ('11111111-1111-4111-8111-111111111111', 'アンケート', '3分ほどで終わります', 'https://example.com/survey', 2);

insert into public.evp_participants (id, event_id, owner_hash, nickname, bio, icon_kind, icon_no, color_no, created_at) values
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111111', repeat('a', 64), 'みなと', '港の近くでパン屋をしています。はじめての参加です。', 'standard', 11, 7, now() - interval '3 hours'),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111111', repeat('b', 64), 'たけのこ', '週末は山にいます。おすすめの低山を教えてください！', 'standard', 4, 5, now() - interval '2 hours'),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111111', repeat('c', 64), 'Chris', '日本語を勉強中です。ゆっくり話してくれるとうれしいです。', 'standard', 18, 9, now() - interval '100 minutes'),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111111', repeat('d', 64), 'ゆずぽん', '', 'default', null, null, now() - interval '80 minutes');

insert into public.evp_messages (event_id, participant_id, body, created_at) values
  ('11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333301', '本日はよろしくお願いします！', now() - interval '60 minutes'),
  ('11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333302', E'さっき話していた山の記事はこちらです。\nhttps://example.com/mountain', now() - interval '35 minutes'),
  ('11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333303', 'ありがとう！読んでみます。', now() - interval '30 minutes');
