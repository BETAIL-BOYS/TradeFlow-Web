jest.mock('soroban-client', () => {
  const serverInstance = {
    getTransaction: jest.fn(),
    getAccount: jest.fn(),
    sendTransaction: jest.fn(),
  };
  const txBuild = {
    toXDR: jest.fn(() => 'MOCK_XDR'),
  };
  const txBuilderInstance = {
    addOperation: jest.fn().mockReturnThis(),
    setTimeout: jest.fn().mockReturnThis(),
    build: jest.fn(() => txBuild),
  };
  return {
    Server: jest.fn(() => serverInstance),
    TransactionBuilder: jest.fn(() => txBuilderInstance),
    Asset: jest.fn((code: string, issuer: string) => ({ code, issuer })),
    Operation: {
      changeTrust: jest.fn((opts: unknown) => ({ type: 'changeTrust', opts })),
    },
    Networks: {
      TESTNET: 'Test SDF Network ; September 2015',
    },
    __mockServer: serverInstance,
  };
});

jest.mock('../walletConnector', () => {
  const connector = {
    connect: jest.fn(),
    disconnect: jest.fn(),
    getPublicKey: jest.fn(),
    signTransaction: jest.fn(),
    getNetwork: jest.fn(),
    isConnected: jest.fn(),
    getWalletType: jest.fn(),
  };
  return {
    createWalletConnector: jest.fn(() => connector),
    FREIGHTER_ID: 'freighter',
    XBULL_ID: 'xbull',
    ALBEDO_ID: 'albedo',
    __mockConnector: connector,
  };
});

jest.mock('../../stores/signatureStore', () => {
  const startSigning = jest.fn();
  const stopSigning = jest.fn();
  return {
    useSignatureStore: {
      getState: () => ({
        startSigning,
        stopSigning,
      }),
    },
    __mockStartSigning: startSigning,
    __mockStopSigning: stopSigning,
  };
});

const sorobanMocks = jest.requireMock('soroban-client') as {
  __mockServer: {
    getTransaction: jest.Mock;
    getAccount: jest.Mock;
    sendTransaction: jest.Mock;
  };
};
const mockGetTransaction = sorobanMocks.__mockServer.getTransaction;
const mockGetAccount = sorobanMocks.__mockServer.getAccount;
const mockSendTransaction = sorobanMocks.__mockServer.sendTransaction;

const walletMocks = jest.requireMock('../walletConnector') as {
  createWalletConnector: jest.Mock;
  __mockConnector: {
    connect: jest.Mock;
    disconnect: jest.Mock;
    getPublicKey: jest.Mock;
    signTransaction: jest.Mock;
    getNetwork: jest.Mock;
    isConnected: jest.Mock;
    getWalletType: jest.Mock;
  };
};
const mockCreateWalletConnector = walletMocks.createWalletConnector;
const mockConnector = walletMocks.__mockConnector;

const signatureMocks = jest.requireMock('../../stores/signatureStore') as {
  __mockStartSigning: jest.Mock;
  __mockStopSigning: jest.Mock;
};
const mockStartSigning = signatureMocks.__mockStartSigning;
const mockStopSigning = signatureMocks.__mockStopSigning;

import {
  connectWallet,
  getConnectedWallet,
  disconnectWallet,
  waitForTransaction,
  addTrustline,
  signTransaction,
  getNetwork,
  isWalletConnected,
  FREIGHTER_ID,
  XBULL_ID,
  ALBEDO_ID,
} from '../stellar';

describe('stellar utility functions', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockConnector.disconnect.mockResolvedValue(undefined);
    await disconnectWallet();
    jest.clearAllMocks();
  });

  it('re-exports wallet provider IDs', () => {
    expect(FREIGHTER_ID).toBe('freighter');
    expect(XBULL_ID).toBe('xbull');
    expect(ALBEDO_ID).toBe('albedo');
  });

  describe('wallet connection lifecycle', () => {
    it('connectWallet connects using default FREIGHTER_ID and returns WalletInfo', async () => {
      const walletInfo = {
        publicKey: 'GBBD67IF633ZHJ2CCYBT6RILOY7Y6S6M5SOW2S2ZQRAGI7XRYB2TOC6S',
        walletType: FREIGHTER_ID,
      };
      mockConnector.connect.mockResolvedValue(walletInfo);

      const result = await connectWallet();

      expect(mockCreateWalletConnector).toHaveBeenCalledWith(FREIGHTER_ID);
      expect(result).toEqual(walletInfo);
    });

    it('connectWallet propagates errors from connector', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockConnector.connect.mockRejectedValue(new Error('User rejected'));

      await expect(connectWallet(XBULL_ID)).rejects.toThrow('User rejected');
      consoleSpy.mockRestore();
    });

    it('getConnectedWallet returns null when disconnected or not initialized', async () => {
      expect(await getConnectedWallet()).toBeNull();

      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: FREIGHTER_ID });
      await connectWallet();

      mockConnector.isConnected.mockResolvedValue(false);
      expect(await getConnectedWallet()).toBeNull();
    });

    it('getConnectedWallet returns WalletInfo when connected and null on error', async () => {
      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: ALBEDO_ID });
      await connectWallet(ALBEDO_ID);

      mockConnector.isConnected.mockResolvedValue(true);
      mockConnector.getPublicKey.mockResolvedValue('GABC');
      mockConnector.getWalletType.mockReturnValue(ALBEDO_ID);

      expect(await getConnectedWallet()).toEqual({ publicKey: 'GABC', walletType: ALBEDO_ID });

      mockConnector.getPublicKey.mockRejectedValue(new Error('locked'));
      expect(await getConnectedWallet()).toBeNull();
    });

    it('disconnectWallet handles errors gracefully', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: FREIGHTER_ID });
      await connectWallet();

      mockConnector.disconnect.mockRejectedValue(new Error('disconnect failed'));
      await expect(disconnectWallet()).resolves.toBeUndefined();
      consoleSpy.mockRestore();
    });

    it('getNetwork and isWalletConnected reflect active connector state', async () => {
      await expect(getNetwork()).rejects.toThrow('No wallet connector available.');
      expect(await isWalletConnected()).toBe(false);

      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: FREIGHTER_ID });
      await connectWallet();

      mockConnector.getNetwork.mockResolvedValue('TESTNET');
      mockConnector.isConnected.mockResolvedValue(true);

      expect(await getNetwork()).toBe('TESTNET');
      expect(await isWalletConnected()).toBe(true);
    });
  });

  describe('signTransaction', () => {
    it('throws when no wallet connector is available', async () => {
      await expect(signTransaction('AAAA')).rejects.toThrow('No wallet connector available.');
    });

    it('toggles signature store and returns signed XDR on success', async () => {
      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: FREIGHTER_ID });
      await connectWallet();
      mockConnector.signTransaction.mockResolvedValue('SIGNED_XDR');

      const result = await signTransaction('RAW_XDR', { transactionDetails: { op: 'mint' } });

      expect(result).toBe('SIGNED_XDR');
      expect(mockStartSigning).toHaveBeenCalledWith('Please sign the transaction in your wallet.', {
        op: 'mint',
      });
      expect(mockStopSigning).toHaveBeenCalledTimes(1);
    });

    it('stops signing state and rethrows when signing fails', async () => {
      mockConnector.connect.mockResolvedValue({ publicKey: 'GABC', walletType: FREIGHTER_ID });
      await connectWallet();
      mockConnector.signTransaction.mockRejectedValue(new Error('Declined'));

      await expect(signTransaction('RAW_XDR')).rejects.toThrow('Declined');
      expect(mockStopSigning).toHaveBeenCalledTimes(1);
    });
  });

  describe('waitForTransaction', () => {
    it('resolves SUCCESS after polling past NOT_FOUND/error states', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      jest.useFakeTimers();
      mockGetTransaction
        .mockRejectedValueOnce(new Error('404 Not Found'))
        .mockResolvedValueOnce({ status: 'NOT_FOUND' })
        .mockResolvedValueOnce({ status: 'SUCCESS' });

      const promise = waitForTransaction('tx-hash-1');
      await jest.advanceTimersByTimeAsync(2000);
      await jest.advanceTimersByTimeAsync(2000);

      await expect(promise).resolves.toBe('SUCCESS');
      jest.useRealTimers();
      logSpy.mockRestore();
      warnSpy.mockRestore();
    });

    it('throws when transaction status is FAILED', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      jest.useFakeTimers();
      mockGetTransaction.mockResolvedValue({ status: 'FAILED' });

      const promise = waitForTransaction('tx-hash-fail');
      const assertion = expect(promise).rejects.toThrow(
        'Transaction monitoring timed out after 30s for hash: tx-hash-fail'
      );
      await jest.advanceTimersByTimeAsync(32000);

      await assertion;
      jest.useRealTimers();
      logSpy.mockRestore();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    });
  });

  describe('addTrustline', () => {
    it('throws when no wallet connector is available', async () => {
      await expect(addTrustline('USDC', 'GISSUER')).rejects.toThrow(
        'No wallet connector available.'
      );
    });

    it('builds, signs, submits trustline transaction, and awaits confirmation', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      mockConnector.getPublicKey.mockResolvedValue('GUSER');
      mockGetAccount.mockResolvedValue({ accountId: () => 'GUSER', sequenceNumber: () => '1' });
      mockConnector.signTransaction.mockResolvedValue('SIGNED_TRUSTLINE_XDR');
      mockSendTransaction.mockResolvedValue({ hash: 'trustline-hash' });
      mockGetTransaction.mockResolvedValue({ status: 'SUCCESS' });

      const status = await addTrustline('USDC', 'GISSUER', FREIGHTER_ID);

      expect(status).toBe('SUCCESS');
      expect(mockGetAccount).toHaveBeenCalledWith('GUSER');
      expect(mockSendTransaction).toHaveBeenCalledTimes(1);
      logSpy.mockRestore();
    });

    it('throws if sendTransaction response has no hash', async () => {
      mockConnector.getPublicKey.mockResolvedValue('GUSER');
      mockGetAccount.mockResolvedValue({ accountId: () => 'GUSER', sequenceNumber: () => '1' });
      mockConnector.signTransaction.mockResolvedValue('SIGNED_TRUSTLINE_XDR');
      mockSendTransaction.mockResolvedValue({});

      await expect(addTrustline('USDC', 'GISSUER', FREIGHTER_ID)).rejects.toThrow(
        'Transaction failed during submission.'
      );
    });
  });
});
