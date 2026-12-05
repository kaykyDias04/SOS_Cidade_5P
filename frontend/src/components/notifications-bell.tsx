"use client";

import * as React from "react";
import { Bell, Check } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { notificacoesAPI, type Notificacao } from "@/src/lib/api";

export function NotificationsBell() {
  const [notificacoes, setNotificacoes] = React.useState<Notificacao[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [loading, setLoading] = React.useState(false);

  const carregarNotificacoes = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificacoesAPI.list();
      if (res.success && res.data) {
        setNotificacoes(res.data.data || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    carregarNotificacoes();
  }, [carregarNotificacoes]);

  const handleMarcarLida = async (id: number) => {
    const res = await notificacoesAPI.markAsRead(id);
    if (res.success) {
      setNotificacoes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, lida: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  };

  const handleMarcarTodas = async () => {
    const res = await notificacoesAPI.markAllAsRead();
    if (res.success) {
      setNotificacoes((prev) => prev.map((n) => ({ ...n, lida: true })));
      setUnreadCount(0);
    }
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) {
          carregarNotificacoes();
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Notificações"
          className="relative"
        >
          <Bell className="h-5 w-5 text-slate-700" />
          {unreadCount > 0 && (
            <span
              data-testid="notificacoes-badge"
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white"
            >
              {unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2">
          <DropdownMenuLabel className="p-0 text-sm font-semibold">
            Notificações
          </DropdownMenuLabel>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarcarTodas}
              className="text-xs text-blue-600 hover:underline"
            >
              Marcar todas como lidas
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {loading && notificacoes.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">
              Carregando notificações...
            </p>
          ) : notificacoes.length === 0 ? (
            <p
              data-testid="notificacoes-vazio"
              className="p-4 text-center text-xs text-slate-500"
            >
              Nenhuma notificação no momento.
            </p>
          ) : (
            notificacoes.map((item) => (
              <div
                key={item.id}
                data-testid="notificacao-item"
                className={`flex flex-col gap-1.5 p-3 text-xs ${
                  item.lida ? "bg-white text-slate-600" : "bg-blue-50/60 text-slate-900"
                }`}
              >
                <p className="leading-snug">{item.mensagem}</p>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">
                    {item.situacao}
                  </span>
                  {!item.lida ? (
                    <button
                      type="button"
                      onClick={() => handleMarcarLida(item.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      <Check className="h-3 w-3" />
                      Marcar como lida
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Lida</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
