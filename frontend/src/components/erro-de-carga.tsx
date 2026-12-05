export function ErroDeCarga({
  mensagem,
  onTentarNovamente,
}: {
  readonly mensagem: string;
  readonly onTentarNovamente: () => void;
}) {
  return (
    <div className="w-full flex items-center justify-center p-8">
      <div role="alert" className="text-center">
        <p className="text-red-600 mb-4">{mensagem}</p>
        <button
          type="button"
          onClick={onTentarNovamente}
          className="px-4 py-2 bg-sky-700 text-white rounded hover:bg-sky-800 cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
