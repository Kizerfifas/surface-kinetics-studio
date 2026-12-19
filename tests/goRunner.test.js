import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';

const spawnMock = vi.hoisted(() => vi.fn());

vi.mock('child_process', () => ({
  spawn: spawnMock,
}));

function fakeProc({ code = 0, stdout = '', stderr = '', error = null } = {}) {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.kill = vi.fn();
  setImmediate(() => {
    if (error) {
      proc.emit('error', error);
      return;
    }
    if (stdout) proc.stdout.emit('data', Buffer.from(stdout));
    if (stderr) proc.stderr.emit('data', Buffer.from(stderr));
    proc.emit('close', code);
  });
  return proc;
}

describe('runInSurfaceAtoms / go commands', () => {
  let runInSurfaceAtoms;
  let goBuild;
  let runSimulation;

  beforeEach(async () => {
    spawnMock.mockReset();
    process.env.SURFACE_ATOMS_PATH = '/tmp/fake-surface-atoms';
    const mod = await import('../server/goRunner.js');
    runInSurfaceAtoms = mod.runInSurfaceAtoms;
    goBuild = mod.goBuild;
    runSimulation = mod.runSimulation;
  });

  afterEach(() => {
    delete process.env.SURFACE_ATOMS_PATH;
  });

  it('runInSurfaceAtoms collects stdout/stderr and exit code', async () => {
    spawnMock.mockReturnValue(fakeProc({ code: 0, stdout: 'ok', stderr: 'warn' }));
    const result = await runInSurfaceAtoms(['go', 'build'], { timeoutMs: 5000 });
    expect(result).toEqual({ stdout: 'ok', stderr: 'warn', code: 0 });
    expect(spawnMock).toHaveBeenCalledWith(
      'go',
      ['build'],
      expect.objectContaining({ cwd: '/tmp/fake-surface-atoms', shell: false }),
    );
  });

  it('rejects when spawn fails (missing go binary)', async () => {
    spawnMock.mockReturnValue(
      fakeProc({ error: Object.assign(new Error('ENOENT'), { code: 'ENOENT' }) }),
    );
    await expect(runInSurfaceAtoms(['go', 'build'])).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('goBuild invokes go build with expected args', async () => {
    spawnMock.mockReturnValue(fakeProc({ code: 0 }));
    await goBuild();
    expect(spawnMock.mock.calls[0][1]).toEqual(['build', '-o', 'surface-atoms', '.']);
  });

  it('runSimulation passes temperature and time as strings', async () => {
    spawnMock.mockReturnValue(fakeProc({ code: 0 }));
    await runSimulation(400, 1e-5);
    expect(spawnMock.mock.calls[0][1]).toEqual(['run', '.', '400', '0.00001']);
  });
});