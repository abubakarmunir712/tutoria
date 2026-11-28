import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/credits.dart';
import '../../core/design/design.dart';
import '../auth/auth_state.dart';
import '../home/student_home_screen.dart' show sinceLabel;

/// Opens the payment page. Tests pass their own.
typedef UrlOpener = Future<bool> Function(Uri url);

Future<bool> _openInBrowser(Uri url) =>
    launchUrl(url, mode: LaunchMode.externalApplication);

/// An account's credits: the balance, packs to buy through theTeller (card or mobile money, on
/// their hosted page), what the credits were spent on, and how much AI the account has used.
class CreditsScreen extends StatefulWidget {
  const CreditsScreen({super.key, UrlOpener? openUrl})
    : openUrl = openUrl ?? _openInBrowser;

  final UrlOpener openUrl;

  @override
  State<CreditsScreen> createState() => _CreditsScreenState();
}

class _CreditsScreenState extends State<CreditsScreen>
    with WidgetsBindingObserver {
  static const _pollEvery = Duration(seconds: 4);
  static const _giveUpAfter = Duration(minutes: 15);

  PackList? _packs;
  String? _error;
  String? _buying; // the pack being started
  String? _pendingId; // a payment we are waiting on
  DateTime? _pendingSince;
  Timer? _poll;
  final _code = TextEditingController();
  bool _redeeming = false;
  String? _redeemError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    _code.dispose();
    super.dispose();
  }

  /// Back from the browser: check straight away rather than waiting for the next tick.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _pendingId != null) _check();
  }

  String get _owner => context.read<AuthState>().me?.id ?? '';

  Future<void> _load() async {
    setState(() => _error = null);
    final store = context.read<CreditsStore>();
    try {
      final packs = await context.read<ApiClient>().creditPacks();
      if (mounted) setState(() => _packs = packs);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = 'Could not load credits. Check your connection.',
        );
      }
    }
    await store.refresh(_owner);
  }

  Future<void> _redeem() async {
    final code = _code.text.trim();
    if (code.isEmpty || _redeeming) return;
    setState(() {
      _redeeming = true;
      _redeemError = null;
    });
    try {
      final result = await context.read<ApiClient>().redeemCode(code);
      if (!mounted) return;
      _code.clear();
      context.read<CreditsStore>().applyBalance(result.balance);
      FocusScope.of(context).unfocus();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('${formatCredits(result.credits)} credits added'),
        ),
      );
      await context.read<CreditsStore>().refresh(_owner);
    } on ApiException catch (e) {
      if (mounted) setState(() => _redeemError = e.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _redeemError =
              'Could not redeem the code. Check your connection.',
        );
      }
    } finally {
      if (mounted) setState(() => _redeeming = false);
    }
  }

  Future<void> _buy(CreditPack pack) async {
    setState(() {
      _buying = pack.id;
      _error = null;
    });
    try {
      final checkout = await context.read<ApiClient>().startCheckout(pack.id);
      final opened = await widget.openUrl(Uri.parse(checkout.checkoutUrl));
      if (!mounted) return;
      if (!opened) {
        setState(() => _error = 'Could not open the payment page. Try again.');
        return;
      }
      setState(() {
        _pendingId = checkout.paymentId;
        _pendingSince = DateTime.now();
      });
      _poll?.cancel();
      _poll = Timer.periodic(_pollEvery, (_) => _check());
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = 'Could not start the payment. Check your connection.',
        );
      }
    } finally {
      if (mounted) setState(() => _buying = null);
    }
  }

  Future<void> _check() async {
    final id = _pendingId;
    if (id == null) return;
    if (DateTime.now().difference(_pendingSince!) > _giveUpAfter) {
      _stopWaiting();
      return;
    }
    try {
      final p = await context.read<ApiClient>().payment(id);
      if (!mounted || _pendingId != id) return;
      if (p.paid) {
        _stopWaiting();
        await context.read<CreditsStore>().refresh(_owner);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Payment received: ${formatCredits(p.credits)} credits added',
            ),
          ),
        );
      } else if (p.failed) {
        _stopWaiting();
        setState(
          () =>
              _error = 'That payment did not go through. Nothing was charged.',
        );
      }
    } catch (_) {
      // Keep waiting: a dropped connection should not lose a payment that is going through.
    }
  }

  void _stopWaiting() {
    _poll?.cancel();
    _poll = null;
    if (mounted) setState(() => _pendingId = null);
  }

  @override
  Widget build(BuildContext context) {
    final summary = context.watch<CreditsStore>().summary;
    final packs = _packs;
    return Scaffold(
      appBar: AppBar(title: const Text('Credits')),
      body: DecoratedBox(
        decoration: const BoxDecoration(gradient: TColors.pageGradient),
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.all(TSpace.page),
            children: [
              _BalanceCard(summary: summary),
              if (_pendingId != null) ...[
                const SizedBox(height: TSpace.md),
                TCard(
                  color: TColors.yellowTint,
                  borderColor: TColors.yellowDeep,
                  child: Row(
                    children: [
                      const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(strokeWidth: 2.5),
                      ),
                      const SizedBox(width: TSpace.md),
                      Expanded(
                        child: Text(
                          'Waiting for your payment to be confirmed…',
                          style: TText.bodyBold,
                        ),
                      ),
                      TextButton(
                        onPressed: _check,
                        child: const Text('Check now'),
                      ),
                    ],
                  ),
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: TSpace.md),
                Text(
                  _error!,
                  style: TText.small.copyWith(color: TColors.danger),
                ),
              ],
              const SizedBox(height: TSpace.xl),
              Text('Have a code?', style: TText.heading),
              const SizedBox(height: TSpace.md),
              TCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    TTextField(
                      controller: _code,
                      hint: 'Enter your code',
                      icon: Icons.confirmation_number_outlined,
                      textCapitalization: TextCapitalization.characters,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _redeem(),
                    ),
                    if (_redeemError != null) ...[
                      const SizedBox(height: TSpace.sm),
                      Text(
                        _redeemError!,
                        style: TText.small.copyWith(color: TColors.danger),
                      ),
                    ],
                    const SizedBox(height: TSpace.md),
                    TButton(
                      label: 'Redeem',
                      loading: _redeeming,
                      onPressed: _redeem,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: TSpace.xl),
              Text('Buy credits', style: TText.heading),
              const SizedBox(height: TSpace.md),
              if (packs == null)
                const Center(child: CircularProgressIndicator())
              else if (!packs.paymentsEnabled)
                TCard(
                  child: Text(
                    'Buying credits is not available yet. Please check back soon.',
                    style: TText.body,
                  ),
                )
              else
                for (final pack in packs.packs) ...[
                  _PackCard(
                    pack: pack,
                    busy: _buying == pack.id,
                    disabled: _buying != null || _pendingId != null,
                    onBuy: () => _buy(pack),
                  ),
                  const SizedBox(height: TSpace.md),
                ],
              if (packs != null && packs.paymentsEnabled)
                Text(
                  'You pay in Ghana cedis by card or mobile money on a secure page '
                  'from theTeller. Credits are added once the payment is confirmed.',
                  style: TText.small,
                ),
              if (summary != null && summary.usage.requests > 0) ...[
                const SizedBox(height: TSpace.xl),
                Text('Last 30 days', style: TText.heading),
                const SizedBox(height: TSpace.md),
                _UsageCard(usage: summary.usage),
              ],
              if (summary != null && summary.history.isNotEmpty) ...[
                const SizedBox(height: TSpace.xl),
                Text('Recent activity', style: TText.heading),
                const SizedBox(height: TSpace.md),
                TCard(
                  child: Column(
                    children: [
                      for (final e in summary.history.take(15))
                        _EntryRow(entry: e),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.summary});

  final CreditSummary? summary;

  @override
  Widget build(BuildContext context) {
    final s = summary;
    return Container(
      padding: const EdgeInsets.all(TSpace.xl),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [TColors.blue600, TColors.blue800],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(TRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Your credits',
            style: TText.bodyBold.copyWith(color: Colors.white70),
          ),
          const SizedBox(height: 4),
          Text(
            s == null ? '…' : formatCredits(s.balance),
            style: TText.display.copyWith(color: Colors.white, fontSize: 44),
          ),
          if (s != null && s.balance <= 0 && s.enforced) ...[
            const SizedBox(height: TSpace.sm),
            Text(
              'Top up to keep asking Tutoria questions.',
              style: TText.body.copyWith(color: TColors.yellow),
            ),
          ],
        ],
      ),
    );
  }
}

class _PackCard extends StatelessWidget {
  const _PackCard({
    required this.pack,
    required this.busy,
    required this.disabled,
    required this.onBuy,
  });

  final CreditPack pack;
  final bool busy;
  final bool disabled;
  final VoidCallback onBuy;

  @override
  Widget build(BuildContext context) {
    return TCard(
      child: Row(
        children: [
          const IconBadge(
            icon: Icons.bolt_rounded,
            color: TColors.yellowDeep,
            size: 44,
          ),
          const SizedBox(width: TSpace.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${formatCredits(pack.credits)} credits',
                  style: TText.subheading,
                ),
                const SizedBox(height: 2),
                Wrap(
                  spacing: TSpace.sm,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(pack.name, style: TText.small),
                    if (pack.bonusPercent > 0)
                      Pill(
                        text: '+${pack.bonusPercent}% bonus',
                        background: TColors.yellowTint,
                        foreground: TColors.ink,
                      ),
                  ],
                ),
              ],
            ),
          ),
          TButton(
            label: formatGhs(pack.amountGhs),
            expanded: false,
            loading: busy,
            onPressed: disabled ? null : onBuy,
          ),
        ],
      ),
    );
  }
}

class _UsageCard extends StatelessWidget {
  const _UsageCard({required this.usage});

  final UsageTotals usage;

  String _k(int n) => n >= 1000000
      ? '${(n / 1000000).toStringAsFixed(1)}M'
      : n >= 1000
      ? '${(n / 1000).toStringAsFixed(1)}K'
      : '$n';

  @override
  Widget build(BuildContext context) {
    Widget cell(String label, String value) => Expanded(
      child: Column(
        children: [
          Text(value, style: TText.subheading),
          Text(label, style: TText.caption),
        ],
      ),
    );
    return TCard(
      child: Column(
        children: [
          Row(
            children: [
              cell('Requests', '${usage.requests}'),
              cell('Credits used', formatCredits(usage.credits)),
            ],
          ),
          const SizedBox(height: TSpace.md),
          Row(
            children: [
              cell('Input tokens', _k(usage.inputTokens)),
              cell('Output tokens', _k(usage.outputTokens)),
              cell('Cached tokens', _k(usage.cachedTokens)),
            ],
          ),
        ],
      ),
    );
  }
}

class _EntryRow extends StatelessWidget {
  const _EntryRow({required this.entry});

  final CreditEntry entry;

  @override
  Widget build(BuildContext context) {
    final gain = entry.credits > 0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Icon(
            gain ? Icons.add_circle_rounded : Icons.remove_circle_rounded,
            color: gain ? TColors.success : TColors.muted,
            size: 22,
          ),
          const SizedBox(width: TSpace.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(entry.label, style: TText.body),
                Text(
                  sinceLabel(entry.createdAt, DateTime.now()),
                  style: TText.caption,
                ),
              ],
            ),
          ),
          Text(
            '${gain ? '+' : '-'}${formatCredits(entry.credits.abs())}',
            style: TText.bodyBold.copyWith(
              color: gain ? TColors.success : TColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}
