import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../components/toast";
import { api } from "./client";
import type { Written } from "./types";

/** Platform paneline yazan işlem: başarıda backend mesajı bildirim olur, platform önbelleği tazelenir. */
export function usePlatformMutation<TBody, TOut>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string | ((vars: TBody) => string),
  opts?: { onSuccess?: (data: TOut) => void },
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (vars: TBody) =>
      api<Written<TOut>>(method, `/platform${typeof path === "function" ? path(vars) : path}`, { body: method === "DELETE" ? undefined : vars }),
    onSuccess: (r) => {
      if (r?.message) toast(r.message);
      qc.invalidateQueries({ queryKey: ["platform"] });
      opts?.onSuccess?.(r?.data);
    },
  });
}
