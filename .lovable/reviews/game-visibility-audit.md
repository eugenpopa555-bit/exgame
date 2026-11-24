# Hidden game behavior audit

Rule: a game hidden by the administrator must disappear from player choices and cannot be newly entered, invited to, started or promoted. Existing earned prizes and settled results stay unchanged.

| Surface | Code read and outcome |
| --- | --- |
| Admin → Games | `GameScheduleAdmin`: Hide/Show previously changed unsaved local state. Now visibility alone saves immediately, verifies stored value and reports failures. Other schedule controls retain explicit Save. |
| Gaming catalog | `gaming.index`, `games`, `game-schedule`: all five cards share confirmed caller-scoped visibility, with loading/error states and three-second visible-screen polling. |
| Wheel and solo racing | Both route wrappers and `GameClosedNotice` read; shared `AppFrame` → `GameVisibilityGate` prevents engines, audio and participation from mounting while hidden. |
| Piano and Last Zone | Both page visibility implementations read; shared gate also prevents their initial effects/3D engine from mounting before settings arrive. |
| Russian draughts | Route, server functions and database actions/commit read; shared gate blocks entry, database checks match/invite/accept/ready and versioned start. Existing chat/move/leave/settled history rules remain unchanged. |
| DEMO racing room URLs | Room route and create/invite/respond/start RPCs read; shared gate covers every room URL, database guards prevent new hidden room creation/invitation/acceptance/start. Decline/cleanup/results remain intact. |
| Global invitation popups | `RaceInvitePopup`, `DraughtsInvites`: both suppress hidden-game invitations. |
| Notifications | `notificari`, `notifications`: recorded history stays readable; Play links and race acceptance no longer offer hidden games. |
| New participation broadcasts | `GamePlayTracker`, `game-plays.functions`, `record_game_play`: reject hidden games before recording/broadcasting. |
| Game availability RPC | `game_is_open`, wheel spin/status, racing start/status and piano start read; common predicate now includes visibility and rejects missing schedules. Rewards/attempt settings unchanged. |
| Scheduled reminders | Both jobs and `enqueue_scheduled_gaming_alerts` read; wheel eligibility uses common availability; general reminders require at least one visible game. Existing timing unchanged. |
| Pending phone/Telegram promotions | Both delivery implementations read; allowlisted participation art/general reminder art recheck visibility before sending. Actual receipts not tested. |
| Earned prizes, finished matches, withdrawals | Prize/wallet architecture, server read paths and delivery image paths checked; no settled data updates or suppression of prize/result delivery added. |
| Home cards and sharing | `WinterGameEntry`, `GameShare` usage and catalog read; general Gaming entry remains, hidden individual cards cannot be shared from the catalog; previous shared links reach the same gate. |

Verification: two actual authenticated temporary accounts exercised all five Admin Hide buttons without Save, other-account card disappearance, blocked direct URLs, admin reload readback and Show restoration. No page errors. Existing visibility values restored; temporary elevated role removed after verification. Targeted unit/database tests cover visibility writes/failures, each game, room entry, versioned start, promotions and unchanged settled records. Web publication and physical-device notification receipt remain separate.