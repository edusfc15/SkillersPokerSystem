import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@skillers/ui';
import { Minus, Plus, Undo2 } from 'lucide-react';
import { gameService } from '../services/game.service';
import { settlementHttpService, type SettlementRecord } from '../http/settlement.service';

interface PaidRecordsAdminProps {
  players: { id: number; name: string }[];
}

const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));

/** Admin: lista registros pagos de um jogador e permite voltá-los para "não pago". */
export function PaidRecordsAdmin({ players }: PaidRecordsAdminProps) {
  const [playerId, setPlayerId] = useState<string>('none');
  const [records, setRecords] = useState<SettlementRecord[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const selectablePlayers = players
    .filter(p => p.id !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const load = async (id: string) => {
    setSelected(new Set());
    if (id === 'none') {
      setRecords([]);
      return;
    }
    setLoading(true);
    try {
      setRecords(await settlementHttpService.getPaid(id));
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : 'Erro ao carregar registros' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMessage(null);
    load(playerId);
  }, [playerId]);

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleUnpay = async () => {
    setSaving(true);
    try {
      const result = await settlementHttpService.markUnpaid([...selected]);
      setMessage({ type: 'success', text: `${result.updated} registro(s) voltaram para não pago.` });
      await load(playerId);
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : 'Erro ao atualizar registros' });
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registros pagos</CardTitle>
        <p className="text-sm text-muted-foreground">
          Volte registros para "não pago" para corrigir um fechamento. Exibe os 200 registros pagos mais recentes do
          jogador.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <Select value={playerId} onValueChange={setPlayerId}>
            <SelectTrigger className="md:w-72">
              <SelectValue placeholder="Selecione um jogador" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecione um jogador</SelectItem>
              {selectablePlayers.map(p => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={selected.size === 0 || saving}
            onClick={() => setConfirmOpen(true)}
            className="flex items-center gap-2"
          >
            <Undo2 className="w-4 h-4" />
            Marcar como não pago ({selected.size})
          </Button>
        </div>

        {message && (
          <div
            className={`p-3 rounded-md text-sm ${
              message.type === 'error' ? 'bg-destructive/20 text-destructive' : 'bg-success/20 text-success'
            }`}
          >
            {message.text}
          </div>
        )}

        {playerId === 'none' ? null : loading ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Carregando...</p>
        ) : records.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Nenhum registro pago para este jogador.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto space-y-1">
            {records.map(r => {
              const isBuyIn = r.type === 'BUY_IN';
              return (
                <label key={r.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    className="w-4 h-4 accent-primary shrink-0"
                  />
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      isBuyIn ? 'bg-success/20 text-success' : 'bg-primary/20 text-primary'
                    }`}
                  >
                    {isBuyIn ? <Plus className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                  </span>
                  <span className="flex-1 text-sm">
                    {isBuyIn ? 'Buy-in' : 'Cashout'} · Jogo #{r.gameId}
                    <span className="text-muted-foreground"> · {formatDateTime(r.createdAt)}</span>
                  </span>
                  <span className={`text-sm font-medium ${isBuyIn ? 'text-success' : 'text-primary'}`}>
                    {gameService.formatCurrency(r.amount)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={open => !saving && setConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marcar como não pago?</AlertDialogTitle>
            <AlertDialogDescription>
              {selected.size} registro(s) voltarão para "não pago" e aparecerão novamente na tela de Fechamento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={e => {
                e.preventDefault();
                handleUnpay();
              }}
            >
              {saving ? 'Salvando...' : 'Confirmar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
