import { useEffect, useState } from 'react';
import { AdminAuthGate } from './components/AdminAuthGate';
import { TopBar, type AppPage } from './components/TopBar';
import { useBingoGame } from './hooks/useBingoGame';
import { generateRandomCardGrid, type BingoGrid } from './lib/bingo';
import { playBallChime } from './lib/sound';
import { AdminPage } from './pages/AdminPage';
import { CheckerPage } from './pages/CheckerPage';

function getPageFromPath(pathname: string): AppPage {
  return pathname.startsWith('/admin') ? 'admin' : 'checker';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>(() =>
    getPageFromPath(window.location.pathname)
  );
  const [soundEnabled, setSoundEnabled] = useState(true);

  const {
    gameState,
    loading,
    error,
    authState,
    refreshAuthStatus,
    loginAdmin,
    setupAdminPassword,
    requestResetCode,
    verifyResetCode,
    logoutAdmin,
    fetchAdminAccount,
    updateAdminAccount,
    requestAdminEmailCode,
    changeAdminPassword,
    drawBall,
    toggleNumber,
    undoLastCall,
    resetRound,
    updateSettings,
    generateCards,
    saveCard,
    deleteCard,
    submitClaim,
    resolveClaim,
    clearClaims,
  } = useBingoGame();

  const [activeCardId, setActiveCardId] = useState<string>('CARD-101');
  const [activeGrid, setActiveGrid] = useState<BingoGrid>(() =>
    generateRandomCardGrid(101 * 7919 + 42)
  );
  const [cardInitializedFromServer, setCardInitializedFromServer] = useState(false);
  const [inspectTrigger, setInspectTrigger] = useState(0);

  // Sync initial selected card with server's first registered card once loaded
  useEffect(() => {
    if (!loading && !cardInitializedFromServer && gameState.cards.length > 0) {
      const first = gameState.cards[0];
      setActiveCardId(first.id);
      setActiveGrid(first.grid);
      setCardInitializedFromServer(true);
    }
  }, [loading, cardInitializedFromServer, gameState.cards]);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPage(getPageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (page: AppPage) => {
    const targetPath = page === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCard = (cardId: string, grid: BingoGrid) => {
    setActiveCardId(cardId);
    setActiveGrid(grid);
  };

  const handleInspectFromAdmin = (cardId: string, grid: BingoGrid) => {
    setActiveCardId(cardId);
    setActiveGrid(grid);
    setInspectTrigger((n) => n + 1);
    navigateTo('checker');
  };

  const isAdminUnlocked = currentPage === 'admin' && authState.authenticated;

  const handleTopBarPrimaryAction = () => {
    if (isAdminUnlocked) {
      void drawBall().then((drawn) => {
        if (drawn !== null && soundEnabled) {
          playBallChime();
        }
      });
    } else if (currentPage === 'admin') {
      navigateTo('checker');
    } else {
      navigateTo('admin');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141923]">
      <TopBar
        currentPage={currentPage}
        onNavigate={navigateTo}
        primaryActionLabel={
          isAdminUnlocked
            ? gameState.calledNumbers.length >= 75
              ? 'Board Full'
              : 'Draw Ball'
            : currentPage === 'admin'
              ? 'Card Checker'
              : 'Open Admin'
        }
        onPrimaryAction={handleTopBarPrimaryAction}
        primaryActionDisabled={isAdminUnlocked && gameState.calledNumbers.length >= 75}
      />

      {error && (
        <div className="mx-auto mt-4 max-w-[1280px] px-4 sm:px-6">
          <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#DC2626]">
            Connection notice: {error}
          </div>
        </div>
      )}

      {currentPage === 'checker' ? (
        <CheckerPage
          gameState={gameState}
          activeCardId={activeCardId}
          activeGrid={activeGrid}
          onSelectCard={handleSelectCard}
          onUpdateGrid={setActiveGrid}
          onSubmitClaim={submitClaim}
          onGoToAdmin={() => navigateTo('admin')}
          inspectTrigger={inspectTrigger}
        />
      ) : authState.authenticated ? (
        <AdminPage
          gameState={gameState}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onDrawBall={drawBall}
          onToggleNumber={toggleNumber}
          onUndoLastCall={undoLastCall}
          onResetRound={resetRound}
          onUpdateSettings={updateSettings}
          onGenerateCards={generateCards}
          onSaveCard={saveCard}
          onDeleteCard={deleteCard}
          onResolveClaim={resolveClaim}
          onClearClaims={clearClaims}
          onInspectCard={handleInspectFromAdmin}
          onLogout={logoutAdmin}
          adminUsername={authState.username}
          onLoadAccount={fetchAdminAccount}
          onUpdateAccount={updateAdminAccount}
          onRequestEmailCode={requestAdminEmailCode}
          onChangePassword={changeAdminPassword}
        />
      ) : (
        <AdminAuthGate
          configured={authState.configured}
          mode={authState.mode}
          loading={authState.loading}
          emailDeliveryConfigured={authState.emailDeliveryConfigured}
          hasRecoveryEmail={authState.hasRecoveryEmail}
          maskedRecoveryEmail={authState.maskedRecoveryEmail}
          backendReachable={authState.backendReachable}
          onRetryConnection={refreshAuthStatus}
          onLogin={loginAdmin}
          onSetup={setupAdminPassword}
          onRequestResetCode={requestResetCode}
          onVerifyResetCode={verifyResetCode}
          onReturnToChecker={() => navigateTo('checker')}
        />
      )}
    </div>
  );
}
