import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { getFollowState, setPlayerFollow } from "@/lib/following.functions";

export function PlayerFollowing({ uid, userId }: { uid: string | null; userId?: string | null | undefined }) {
  const { userId: viewer } = useAuth();
  const { lang } = useI18n();
  const ru = lang === "ru";
  const load = useServerFn(getFollowState);
  const save = useServerFn(setPlayerFollow);
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: ["player-follow", viewer, userId, uid],
    enabled: !!viewer && (!!userId || !!uid),
    queryFn: () => load({ data: { userId, uid } }),
    refetchInterval: 15000,
  });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["player-follow"] });
      await qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error(ru ? "Не удалось сохранить. Попробуй ещё раз." : "Nu s-a putut salva. Încearcă din nou."),
  });
  if (!viewer || (!state.isPending && !state.isError && !state.data)) return null;
  const player = state.data;
  return <div className="ff-id-followers" aria-live="polite">
    <span>{ru ? "Подписчики" : "Urmăritori"} <strong>{player ? Number(player.followers).toLocaleString(ru ? "ru-RU" : "ro-RO") : "—"}</strong></span>
    {state.isError && <Button variant="ghost" className="ff-id-follow" onClick={() => state.refetch()}>{ru ? "Повторить" : "Reîncearcă"}</Button>}
    {player && !player.self && <Button variant="ghost" className="ff-id-follow" disabled={mutation.isPending} aria-pressed={player.following} onClick={() => mutation.mutate({ data: { userId: player.player_id, follow: !player.following } })}>
      {player.following ? <UserCheck aria-hidden /> : <UserPlus aria-hidden />}
      {player.following ? (ru ? "Отписаться" : "Nu mai urmări") : (ru ? "Подписаться" : "Urmărește")}
    </Button>}
  </div>;
}