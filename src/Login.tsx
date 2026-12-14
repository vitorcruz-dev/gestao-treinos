import React, { useState } from 'react';

interface LoginProps {
  onLogin: (user: string, pass: string) => void;
  error: string;
  onAthleteMode: () => void;
}

export default function Login({ onLogin, error, onAthleteMode }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(username, password);
  };

  return (
    <div className="flex min-h-screen bg-[#090e17] items-center justify-center p-4">
      <div className="bg-[#151c2c] border border-slate-800/60 p-8 rounded-2xl w-full max-w-md shadow-2xl">
        <div className="text-center mb-8">
          <div className="bg-slate-800/50 w-16 h-16 rounded-2xl flex items-center justify-center border border-slate-700/50 shadow-sm mx-auto mb-4">
            <span className="text-white font-bold text-2xl">SP<span className="text-blue-500">.</span></span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">ScoutPro</h1>
          <p className="text-slate-400 text-sm mt-1">Acesso Equipa Técnica</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Utilizador / Email
            </label>
            <input
              required
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-[#0f1523] border border-slate-700/80 rounded-lg p-3 text-sm text-white focus:ring-1 focus:ring-blue-500 outline-none"
              placeholder="Introduza o seu utilizador"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Palavra-Passe
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0f1523] border border-slate-700/80 rounded-lg p-3 text-sm text-white focus:ring-1 focus:ring-blue-500 outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium p-3 rounded-lg text-center">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3.5 rounded-lg shadow-md transition-colors text-sm mt-2"
          >
            Entrar como Staff
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-800/80">
          <button
            type="button"
            onClick={onAthleteMode}
            className="w-full bg-slate-800/70 hover:bg-slate-700 text-slate-200 font-semibold py-3.5 rounded-xl border border-slate-700/80 transition-all text-sm flex items-center justify-center gap-2"
          >
            <span>👕</span> Login Atletas
          </button>
        </div>
      </div>
    </div>
  );
}