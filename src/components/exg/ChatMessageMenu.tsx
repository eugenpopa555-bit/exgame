import { Flag, Heart, MoreVertical, Pencil, Reply, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n";
import { useSignedUrl } from "@/lib/storage";

export function ChatPhoto({ path }: { path: string }) {
  const url = useSignedUrl("chat-images", path);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Foto" className="my-1 max-h-72 max-w-full rounded-lg object-contain" /></a> : <div className="h-36 w-48 max-w-full animate-pulse rounded-lg bg-muted" />;
}

export function ChatMessageMenu({ time, mine, canDelete = mine, canEdit = mine, onLike, onReply, onEdit, onDelete, onReport }: {
  time: string; mine: boolean; canDelete?: boolean; canEdit?: boolean;
  onLike: () => void; onReply: () => void; onEdit: () => void; onDelete: () => void; onReport?: () => void;
}) {
  const ru = useI18n().lang === "ru";
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-7 shrink-0 text-muted-foreground" aria-label={ru ? "Действия сообщения" : "Opțiuni mesaj"}><MoreVertical size={17} /></Button></DropdownMenuTrigger>
    <DropdownMenuContent side="bottom" align={mine ? "end" : "start"} sideOffset={6} collisionPadding={12} className="chat-message-menu w-56 rounded-lg p-2">
      <p className="px-3 py-2 text-xs text-muted-foreground">{time}</p>
      <DropdownMenuItem className="min-h-11" onSelect={onReply}><Reply />{ru ? "Ответить" : "Răspunde"}</DropdownMenuItem>
      <DropdownMenuItem className="min-h-11" onSelect={onLike}><Heart />{ru ? "Нравится" : "Apreciază"}</DropdownMenuItem>
      {canEdit && <DropdownMenuItem className="min-h-11" onSelect={onEdit}><Pencil />{ru ? "Изменить" : "Editează"}</DropdownMenuItem>}
      {canDelete && <DropdownMenuItem className="min-h-11 text-destructive" onSelect={onDelete}><Trash2 />{ru ? "Удалить" : "Șterge"}</DropdownMenuItem>}
      {onReport && !mine && <DropdownMenuItem className="min-h-11" onSelect={onReport}><Flag />{ru ? 'Пожаловаться' : 'Raportează'}</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}