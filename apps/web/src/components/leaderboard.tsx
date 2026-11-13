import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@skillers/ui";
import { Crown, Gamepad2, TrendingUp, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../contexts/auth-context";
import { analyticsHttpService, type RankingEntry, type RankingFilter } from "../http/analytics.service";

type FilterLabel = "Último Jogo" | "Mês Atual" | "Ano Atual" | "Sempre";

const FILTER_MAP: Record<FilterLabel, RankingFilter> = {
  "Último Jogo": "LAST_GAME",
  "Mês Atual": "CURRENT_MONTH",
  "Ano Atual": "CURRENT_YEAR",
  "Sempre": "ALL_TIME",
};

const FILTER_LABELS: FilterLabel[] = ["Último Jogo", "Mês Atual", "Ano Atual", "Sempre"];

// Estilos do pódio por posição (índice 0 = 1º lugar).
// No desktop a ordem visual é 2º | 1º | 3º, com degraus de alturas decrescentes.
const PODIUM_STYLES = [
  {
    order: "md:order-2",
    gradient: "bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-600",
    ring: "ring-4 ring-yellow-300/60 shadow-2xl shadow-amber-500/40",
    step: "bg-gradient-to-b from-amber-500 to-amber-700",
    stepHeight: "h-32",
    padding: "pt-6 pb-6",
    medalSize: "text-5xl",
    avatarSize: "h-24 w-24",
    initialsSize: "text-2xl",
    nameSize: "text-xl",
    profitSize: "text-3xl",
  },
  {
    order: "md:order-1",
    gradient: "bg-gradient-to-br from-slate-300 via-slate-400 to-slate-600",
    ring: "ring-2 ring-slate-200/50 shadow-xl",
    step: "bg-gradient-to-b from-slate-400 to-slate-600",
    stepHeight: "h-20",
    padding: "pt-5 pb-5",
    medalSize: "text-4xl",
    avatarSize: "h-20 w-20",
    initialsSize: "text-xl",
    nameSize: "text-lg",
    profitSize: "text-2xl",
  },
  {
    order: "md:order-3",
    gradient: "bg-gradient-to-br from-orange-300 via-amber-700 to-amber-900",
    ring: "shadow-lg",
    step: "bg-gradient-to-b from-amber-700 to-amber-900",
    stepHeight: "h-12",
    padding: "pt-4 pb-4",
    medalSize: "text-3xl",
    avatarSize: "h-16 w-16",
    initialsSize: "text-lg",
    nameSize: "text-base",
    profitSize: "text-xl",
  },
];

export function Leaderboard() {
  const { user } = useAuth();
  const isAdmin = !!user?.isadmin;
  const visibleFilters = isAdmin
    ? FILTER_LABELS
    : FILTER_LABELS.filter((label) => label !== "Sempre");

  const [activeFilter, setActiveFilter] = useState<FilterLabel>(isAdmin ? "Sempre" : "Ano Atual");
  const [entries, setEntries] = useState<RankingEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Garante que não-admins nunca fiquem com o filtro "Sempre" ativo
  useEffect(() => {
    if (!isAdmin && activeFilter === "Sempre") setActiveFilter("Ano Atual");
  }, [isAdmin, activeFilter]);

  useEffect(() => {
    if (!isAdmin && activeFilter === "Sempre") return;
    setLoading(true);
    analyticsHttpService
      .getRanking(FILTER_MAP[activeFilter])
      .then((res) => setEntries(res.entries))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [activeFilter, isAdmin]);

  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);

  const formatProfit = (profit: number) => {
    const isPositive = profit >= 0;
    const sign = isPositive ? "+" : "";
    return (
      <span className={isPositive ? "text-green-500" : "text-red-500"}>
        {sign}R${Math.abs(profit).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
      </span>
    );
  };

  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const getRankIcon = (rank: number) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return rank.toString();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Classificação</h1>
        <p className="text-muted-foreground">Ranking de performance dos jogadores</p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap space-x-1 bg-muted p-1 rounded-lg w-fit">
        {visibleFilters.map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => setActiveFilter(label)}
            className={`px-3 md:px-4 py-2 text-xs md:text-sm font-medium rounded-md transition-colors ${
              activeFilter === label
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando...</div>
      ) : entries.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">Nenhum dado disponível</div>
      ) : (
        <>
          {/* Top 3 */}
          {topThree.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-3 md:items-end pt-4">
              {topThree.map((player, index) => {
                const style = PODIUM_STYLES[index];
                const sign = player.totalProfit >= 0 ? "+" : "-";
                return (
                  <div key={player.playerId} className={`flex flex-col ${style.order}`}>
                    <Card
                      className={`${style.gradient} ${style.ring} text-white relative overflow-hidden border-0 md:rounded-b-none`}
                    >
                      <CardContent className={`flex flex-col items-center text-center ${style.padding}`}>
                        {index === 0 && (
                          <Crown className="h-8 w-8 md:h-10 md:w-10 text-yellow-100 drop-shadow mb-1" />
                        )}
                        <div className={`${style.medalSize} leading-none mb-2`}>{getRankIcon(player.rank)}</div>
                        <Avatar className={`${style.avatarSize} border-4 border-white/40 shadow-lg`}>
                          <AvatarFallback className={`bg-white/20 text-white font-bold ${style.initialsSize}`}>
                            {getInitials(player.playerName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className={`font-bold mt-3 ${style.nameSize}`}>{player.playerName}</div>
                        <div className="text-xs uppercase tracking-wide opacity-80 mt-2">Lucro</div>
                        <div className={`font-extrabold ${style.profitSize}`}>
                          {sign}R${Math.abs(player.totalProfit).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </div>
                        <div className="grid grid-cols-2 gap-4 w-full mt-4 pt-3 border-t border-white/20 text-sm">
                          <div>
                            <div className="text-xs opacity-75">Jogos</div>
                            <div className="font-semibold">{player.gamesPlayed}</div>
                          </div>
                          <div>
                            <div className="text-xs opacity-75">Aproveitamento</div>
                            <div className="font-semibold">{player.winRate}%</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    {/* Degrau do pódio (só desktop) */}
                    <div
                      className={`hidden md:flex items-center justify-center rounded-b-lg ${style.step} ${style.stepHeight}`}
                    >
                      <span className="text-4xl font-black text-white/80">{player.rank}º</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Rest of leaderboard */}
          {rest.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Trophy className="h-5 w-5" />
                  <span>Classificação</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {/* Desktop */}
                <div className="hidden md:block">
                  <div className="grid grid-cols-5 gap-4 p-4 text-sm font-medium text-muted-foreground border-b">
                    <div>Pos.</div>
                    <div>Jogador</div>
                    <div className="flex items-center space-x-1"><Gamepad2 className="h-4 w-4" /><span>Jogos</span></div>
                    <div className="flex items-center space-x-1"><TrendingUp className="h-4 w-4" /><span>Lucro</span></div>
                    <div>Aproveitamento</div>
                  </div>
                  {rest.map((player) => (
                    <div key={player.playerId} className="grid grid-cols-5 gap-4 p-4 hover:bg-muted/50 transition-colors border-b last:border-b-0">
                      <div className="font-medium">{player.rank}</div>
                      <div className="flex items-center space-x-3">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={`https://api.dicebear.com/7.x/initials/svg?seed=${player.playerName}&backgroundColor=EC681B`} />
                          <AvatarFallback className="bg-primary text-primary-foreground text-xs">{getInitials(player.playerName)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-sm">{player.playerName}</span>
                      </div>
                      <div>{player.gamesPlayed}</div>
                      <div>{formatProfit(player.totalProfit)}</div>
                      <div>{player.winRate}%</div>
                    </div>
                  ))}
                </div>

                {/* Mobile */}
                <div className="md:hidden space-y-4 p-4">
                  {rest.map((player) => (
                    <div key={player.playerId} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="bg-orange-500 text-white text-sm font-bold w-8 h-8 rounded-full flex items-center justify-center">{player.rank}</div>
                          <Avatar className="h-10 w-10">
                            <AvatarFallback className="bg-primary text-primary-foreground text-sm">{getInitials(player.playerName)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{player.playerName}</span>
                        </div>
                        <div className="text-right">
                          <div className="font-bold">{formatProfit(player.totalProfit)}</div>
                          <div className="text-sm text-muted-foreground">{player.winRate}% aproveitamento</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
