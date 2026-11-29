import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Input,
} from '@skillers/ui';
import { AlertCircle, CheckCircle, ChevronDown, ChevronRight, FileDown, Minus, Plus, Search, Wallet } from 'lucide-react';
import { useAuth } from '../contexts/auth-context';
import { exportSettlementPdf } from '../lib/settlement-pdf';
import { gameService } from '../services/game.service';
import {
  settlementBalance,
  settlementHttpService,
  type PlayerPendingSettlement,
  type SettlementRecord,
} from '../http/settlement.service';

const fmt = (v: number) => gameService.formatCurrency(v);

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));

const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));

/** Texto do saldo do ponto de vista do clube */
function BalanceBadge({ balance, className = '' }: { balance: number; className?: string }) {
  if (Math.abs(balance) < 0.005) {
    return <span className={`px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground ${className}`}>Zerado</span>;
  }
  const playerPays = balance < 0;
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
        playerPays ? 'bg-destructive/20 text-destructive' : 'bg-success/20 text-success'
      } ${className}`}
    >
      {playerPays ? 'Jogador paga ' : 'Jogador recebe '}
      {fmt(Math.abs(balance))}
    </span>
  );
}

/** Registros agrupados por jogo, preservando a ordem cronológica */
function groupByGame(records: SettlementRecord[]) {
  const groups = new Map<string, { gameId: string; gameDate: string; records: SettlementRecord[] }>();
  for (const r of records) {
    let g = groups.get(r.gameId);
    if (!g) {
      g = { gameId: r.gameId, gameDate: r.gameDate, records: [] };
      groups.set(r.gameId, g);
    }
    g.records.push(r);
  }
  return [...groups.values()];
}

export function SettlementPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const gameIdFilter = searchParams.get('gameId');

  const [pending, setPending] = useState<PlayerPendingSettlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedPlayers, setSelectedPlayers] = useState<Set<string>>(new Set());
  const [selectedRecords, setSelectedRecords] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPending(await settlementHttpService.getPending());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar registros pendentes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.isadmin) {
      navigate('/app');
      return;
    }
    load();
  }, [user, navigate, load]);

  // Aberto a partir de um jogo finalizado: pré-seleciona os jogadores e os registros daquele jogo
  useEffect(() => {
    if (!gameIdFilter || pending.length === 0) return;
    const players = new Set<string>();
    const records = new Set<string>();
    for (const p of pending) {
      const fromGame = p.records.filter(r => r.gameId === gameIdFilter);
      if (fromGame.length === 0) continue;
      players.add(p.playerId);
      fromGame.forEach(r => records.add(r.id));
    }
    setSelectedPlayers(players);
    setSelectedRecords(records);
  }, [gameIdFilter, pending]);

  const visiblePlayers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    const list = term ? pending.filter(p => p.playerName.toLocaleLowerCase('pt-BR').includes(term)) : pending;
    // Selecionados primeiro, mantendo a ordem alfabética dentro de cada grupo
    return [...list].sort((a, b) => Number(selectedPlayers.has(b.playerId)) - Number(selectedPlayers.has(a.playerId)));
  }, [pending, search, selectedPlayers]);

  const togglePlayer = (player: PlayerPendingSettlement) => {
    const ids = player.records.map(r => r.id);
    const isSelected = selectedPlayers.has(player.playerId);
    setSelectedPlayers(prev => {
      const next = new Set(prev);
      if (isSelected) next.delete(player.playerId);
      else next.add(player.playerId);
      return next;
    });
    setSelectedRecords(prev => {
      const next = new Set(prev);
      ids.forEach(id => (isSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const toggleRecord = (id: string) =>
    setSelectedRecords(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const setPlayerRecords = (player: PlayerPendingSettlement, checked: boolean) =>
    setSelectedRecords(prev => {
      const next = new Set(prev);
      player.records.forEach(r => (checked ? next.add(r.id) : next.delete(r.id)));
      return next;
    });

  // Resumo do que será marcado como pago
  const summary = useMemo(() => {
    const perPlayer = pending
      .filter(p => selectedPlayers.has(p.playerId))
      .map(p => {
        const records = p.records.filter(r => selectedRecords.has(r.id));
        return { player: p, records, ...settlementBalance(records) };
      })
      .filter(p => p.records.length > 0);
    const all = perPlayer.flatMap(p => p.records);
    return { perPlayer, recordIds: all.map(r => r.id), ...settlementBalance(all) };
  }, [pending, selectedPlayers, selectedRecords]);

  const [exporting, setExporting] = useState(false);

  // Com seleção: exporta só os registros selecionados. Sem seleção: todos os jogadores visíveis (respeita a busca).
  const handleExportPdf = async () => {
    setExporting(true);
    setError(null);
    try {
      const hasSelection = summary.recordIds.length > 0;
      const players = hasSelection
        ? summary.perPlayer.map(p => ({ playerName: p.player.playerName, records: p.records }))
        : [...visiblePlayers]
            .sort((a, b) => a.playerName.localeCompare(b.playerName, 'pt-BR'))
            .map(p => ({ playerName: p.playerName, records: p.records }));
      const subtitle = hasSelection
        ? 'Registros selecionados'
        : search.trim()
          ? `Pendências filtradas por "${search.trim()}"`
          : 'Todas as pendências';
      await exportSettlementPdf(players, { subtitle });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao gerar PDF');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await settlementHttpService.markPaid(summary.recordIds);
      const skipped = result.requested - result.updated;
      setSuccess(
        `${result.updated} registro(s) de ${summary.perPlayer.length} jogador(es) marcado(s) como pago.` +
          (skipped > 0 ? ` ${skipped} já estavam pagos ou não puderam ser alterados.` : ''),
      );
      setSelectedPlayers(new Set());
      setSelectedRecords(new Set());
      if (gameIdFilter) setSearchParams({});
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao marcar registros como pagos');
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  if (!user?.isadmin) return null;

  return (
    <div className="space-y-6 pb-40">
      <div>
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
          <Wallet className="w-8 h-8 text-primary" />
          Fechamento
        </h1>
        <p className="text-muted-foreground">
          Selecione os jogadores e os registros de jogos finalizados que serão marcados como pagos.
        </p>
      </div>

      {gameIdFilter && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Jogadores e registros do <strong>jogo #{gameIdFilter}</strong> pré-selecionados. As pendências de outros
              jogos aparecem desmarcadas.
            </span>
            <button type="button" className="text-sm underline" onClick={() => setSearchParams({})}>
              Limpar filtro
            </button>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert>
          <CheckCircle className="h-4 w-4 text-success" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar jogador"
            className="pl-9"
          />
        </div>
        <Button
          variant="outline"
          onClick={handleExportPdf}
          disabled={exporting || loading || (summary.recordIds.length === 0 && visiblePlayers.length === 0)}
          className="flex items-center gap-2 shrink-0"
          title={summary.recordIds.length > 0 ? 'Exportar registros selecionados' : 'Exportar lista de pendências'}
        >
          <FileDown className="w-4 h-4" />
          <span className="hidden sm:inline">{exporting ? 'Gerando...' : 'Exportar PDF'}</span>
        </Button>
      </div>

      {loading ? (
        <p className="text-center py-12 text-muted-foreground">Carregando...</p>
      ) : pending.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <CheckCircle className="w-10 h-10 mx-auto mb-3 text-success" />
          Nenhum registro pendente em jogos finalizados.
        </div>
      ) : visiblePlayers.length === 0 ? (
        <p className="text-center py-12 text-muted-foreground">Nenhum jogador encontrado.</p>
      ) : (
        <div className="space-y-3">
          {visiblePlayers.map(player => {
            const isSelected = selectedPlayers.has(player.playerId);
            const total = settlementBalance(player.records);
            const selectedOfPlayer = player.records.filter(r => selectedRecords.has(r.id));
            const allChecked = selectedOfPlayer.length === player.records.length;

            return (
              <div
                key={player.playerId}
                className={`border rounded-lg bg-card transition-colors ${isSelected ? 'border-primary' : 'border-border'}`}
              >
                <label className="flex items-center gap-3 p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => togglePlayer(player)}
                    className="w-5 h-5 accent-primary shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{player.playerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {player.records.length} registro(s) pendente(s) em {groupByGame(player.records).length} jogo(s)
                    </p>
                  </div>
                  <BalanceBadge balance={total.balance} />
                  {isSelected ? (
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                </label>

                {isSelected && (
                  <div className="border-t border-border px-4 pb-4">
                    <div className="flex items-center justify-between py-3 text-sm">
                      <span className="text-muted-foreground">
                        {selectedOfPlayer.length} de {player.records.length} selecionado(s)
                      </span>
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setPlayerRecords(player, !allChecked)}
                      >
                        {allChecked ? 'Desmarcar todos' : 'Marcar todos'}
                      </button>
                    </div>

                    <div className="space-y-3">
                      {groupByGame(player.records).map(group => (
                        <div key={group.gameId}>
                          <p className="text-xs font-medium text-muted-foreground mb-1">
                            <Link to={`/app/games/${group.gameId}`} className="hover:underline">
                              Jogo #{group.gameId}
                            </Link>{' '}
                            · {formatDate(group.gameDate)}
                          </p>
                          <div className="space-y-1">
                            {group.records.map(record => {
                              const isBuyIn = record.type === 'BUY_IN';
                              return (
                                <label
                                  key={record.id}
                                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={selectedRecords.has(record.id)}
                                    onChange={() => toggleRecord(record.id)}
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
                                    {isBuyIn ? 'Buy-in' : 'Cashout'}
                                    <span className="text-muted-foreground"> · {formatDateTime(record.createdAt)}</span>
                                  </span>
                                  <span className={`text-sm font-medium ${isBuyIn ? 'text-success' : 'text-primary'}`}>
                                    {fmt(record.amount)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Resumo fixo */}
      {summary.recordIds.length > 0 && (
        <div className="fixed bottom-14 md:bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex-1 text-sm space-y-1">
              <p className="font-medium">
                {summary.recordIds.length} registro(s) de {summary.perPlayer.length} jogador(es)
              </p>
              <p className="text-muted-foreground">
                Buy-ins {fmt(summary.buyIns)} · Cashouts {fmt(summary.cashouts)}
              </p>
            </div>
            <Button onClick={() => setConfirmOpen(true)} disabled={saving} className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4" />
              Marcar como pago
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={open => !saving && setConfirmOpen(open)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar fechamento</AlertDialogTitle>
            <AlertDialogDescription>
              {summary.recordIds.length} registro(s) serão marcados como pagos. Esta ação é definitiva — só um
              administrador pode desfazê-la pela tela de Admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-64 overflow-y-auto space-y-2 text-sm">
            {summary.perPlayer.map(p => (
              <div key={p.player.playerId} className="flex items-center justify-between gap-3 border-b border-border pb-2">
                <div className="min-w-0">
                  <p className="font-medium truncate">{p.player.playerName}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.records.length} registro(s) · Buy-ins {fmt(p.buyIns)} · Cashouts {fmt(p.cashouts)}
                  </p>
                </div>
                <BalanceBadge balance={p.balance} />
              </div>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={e => {
                e.preventDefault(); // mantém o diálogo aberto até concluir
                handleConfirm();
              }}
            >
              {saving ? 'Salvando...' : 'Confirmar pagamento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
