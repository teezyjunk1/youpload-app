/**
 * Youpload! Smart Tags Parsing & Template Engine Test Suite
 * Comprehensive 4-Tier Test Suite for Smart Tags, Presets, Formatting & YouTube Template Integration
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { loadTs } from './helpers/load-ts.mjs';

const {
  stripAudioExtension,
  formatNickname,
  formatText,
  formatKey,
  isBpmToken,
  isKeyToken,
  splitBpmAndKey,
  isDetuneToken,
  autoDetectPattern,
  parseFilename,
  applySmartTags,
  applySmartTagsToTags,
} = await loadTs('shared/client/utils/smartTags.ts');

describe('Smart Tags & Filename Parser Engine', () => {
  it('correctly extracts beat name, bpm, yourname, and collaborators from space-separated filename', () => {
    const pattern = '{beatname} {bpm} {yourname} {collaborator1} {collaborator2}';
    const filename = 'EUPHORIA 145 APEX SKYE BLAZE.wav';
    const parsed = parseFilename(filename, { pattern });

    assert.equal(parsed.beatname, 'EUPHORIA');
    assert.equal(parsed.bpm, '145');
    assert.equal(parsed.yourname, 'APEX');
    assert.equal(parsed.collaborator1, 'SKYE');
    assert.equal(parsed.collaborator2, 'BLAZE');
    assert.equal(parsed.collaborators, 'SKYE x BLAZE');
    assert.equal(parsed.producers, 'APEX x SKYE x BLAZE');
  });

  it('correctly extracts beat name, bpm, key, yourname, and collaborator with handles', () => {
    const pattern = '{beatname} {bpm} {key} {yourname} {collaborator1}';
    const filename = 'midnight 132 f#m @prodbyapex @skye.mp3';
    const parsed = parseFilename(filename, { pattern });

    assert.equal(parsed.beatname, 'midnight');
    assert.equal(parsed.bpm, '132');
    assert.equal(parsed.key, 'f#m');
    assert.equal(parsed.yourname, '@prodbyapex');
    assert.equal(parsed.collaborator1, '@skye');
    assert.equal(parsed.collaborators, '@skye');
    assert.equal(parsed.producers, '@prodbyapex x @skye');
  });

  it('enforces "@" sign on handles when atSignOption is "add"', () => {
    const pattern = '{beatname} {bpm} {yourname} {collaborator1}';
    const filename = 'Tokyo 140 apex metro.mp3';
    const parsed = parseFilename(filename, { pattern, atSignOption: 'add' });

    assert.equal(parsed.yourname, '@apex');
    assert.equal(parsed.collaborator1, '@metro');
    assert.equal(parsed.collaborators, '@metro');
    assert.equal(parsed.producers, '@apex x @metro');
  });

  it('strips "@" sign from handles when atSignOption is "remove"', () => {
    const pattern = '{beatname} {bpm} {yourname} {collaborator1}';
    const filename = 'Tokyo 140 @apex @metro.mp3';
    const parsed = parseFilename(filename, { pattern, atSignOption: 'remove' });

    assert.equal(parsed.yourname, 'apex');
    assert.equal(parsed.collaborator1, 'metro');
    assert.equal(parsed.collaborators, 'metro');
    assert.equal(parsed.producers, 'apex x metro');
  });

  it('formats letter casing to UPPERCASE across extracted fields', () => {
    const pattern = '{beatname} {bpm} {key} {yourname}';
    const filename = 'sunset vibes 135 c#m @apex.mp3';
    const parsed = parseFilename(filename, { pattern, casingOption: 'uppercase' });

    assert.equal(parsed.beatname, 'SUNSET VIBES');
    assert.equal(parsed.bpm, '135');
    assert.equal(parsed.key, 'C#M');
    assert.equal(parsed.yourname, '@APEX');
  });

  it('formats letter casing to lowercase across extracted fields', () => {
    const pattern = '{beatname} {bpm} {yourname}';
    const filename = 'DARK KNIGHT 140 @APEX.wav';
    const parsed = parseFilename(filename, { pattern, casingOption: 'lowercase' });

    assert.equal(parsed.beatname, 'dark knight');
    assert.equal(parsed.bpm, '140');
    assert.equal(parsed.yourname, '@apex');
  });

  it('formats letter casing to Title Case across extracted fields', () => {
    const pattern = '{beatname} {bpm} {key} {yourname} {collaborator1}';
    const filename = 'neon city 130 d#m apex skye.wav';
    const parsed = parseFilename(filename, { pattern, casingOption: 'titlecase' });

    assert.equal(parsed.beatname, 'Neon City');
    assert.equal(parsed.bpm, '130');
    assert.equal(parsed.key, 'D#m');
    assert.equal(parsed.yourname, 'Apex');
    assert.equal(parsed.collaborator1, 'Skye');
  });

  it('handles multi-word beat names anchored by BPM token', () => {
    const pattern = '{beatname} {bpm} {yourname} {collaborator1}';
    const filename = 'Late Night In Atlanta 142 Apex Metro.wav';
    const parsed = parseFilename(filename, { pattern });

    assert.equal(parsed.beatname, 'Late Night In Atlanta');
    assert.equal(parsed.bpm, '142');
    assert.equal(parsed.yourname, 'Apex');
    assert.equal(parsed.collaborator1, 'Metro');
  });

  it('replaces all smart tag variables in a template title', () => {
    const template = '[FREE] {beatname} ({bpm} BPM) x {key} - prod. {yourname} x {collaborators}';
    const tags = {
      beatname: 'Midnight',
      bpm: '132',
      key: 'F#m',
      yourname: '@prodbyapex',
      collaborators: '@skye',
    };
    const rendered = applySmartTags(template, tags);
    assert.equal(rendered, '[FREE] Midnight (132 BPM) x F#m - prod. @prodbyapex x @skye');
  });

  it('replaces smart tags in template description and tag arrays cleanly', () => {
    const descriptionTemplate = 'Beat: {beatname}\nTempo: {bpm} BPM\nKey: {key}\nProduced by: {producers}';
    const tagsTemplate = ['{beatname}', '{beatname} type beat', '{bpm} bpm', '{key}', '{yourname}'];
    const tags = {
      beatname: 'Euphoria',
      bpm: '145',
      key: 'Am',
      yourname: 'Apex',
      producers: 'Apex x Skye',
    };

    const renderedDesc = applySmartTags(descriptionTemplate, tags);
    assert.equal(
      renderedDesc,
      'Beat: Euphoria\nTempo: 145 BPM\nKey: Am\nProduced by: Apex x Skye'
    );

    const renderedTags = applySmartTagsToTags(tagsTemplate, tags);
    assert.deepEqual(renderedTags, [
      'Euphoria',
      'Euphoria type beat',
      '145 bpm',
      'Am',
      'Apex',
    ]);
  });

  it('correctly splits glued BPM and Key tokens (e.g. 132f#m, 140bpmC#m, 150_Am, f#m132)', () => {
    const r1 = splitBpmAndKey('132f#m');
    assert.deepEqual(r1, { bpm: '132', key: 'f#m', order: 'bpm-key', sep: '' });

    const r2 = splitBpmAndKey('140bpmC#m');
    assert.deepEqual(r2, { bpm: '140', key: 'C#m', order: 'bpm-key', sep: '' });

    const r3 = splitBpmAndKey('150_Am');
    assert.deepEqual(r3, { bpm: '150', key: 'Am', order: 'bpm-key', sep: '_' });

    const r4 = splitBpmAndKey('f#m132');
    assert.deepEqual(r4, { bpm: '132', key: 'f#m', order: 'key-bpm', sep: '' });
  });

  it('auto-detects pattern with glued BPM and Key tokens', () => {
    const pattern1 = autoDetectPattern('midnight 132f#m @prodbyapex @skye.mp3');
    assert.equal(pattern1, '{beatname} {bpm}{key} {yourname} {coprod1}');

    const pattern2 = autoDetectPattern('Late Night In Atlanta 142 Am Apex Metro.wav');
    assert.equal(pattern2, '{beatname} {bpm} {key} {yourname} {coprod1}');
  });

  it('parses filenames with glued BPM and Key tokens accurately', () => {
    const pattern = '{beatname} {bpm}{key} {yourname} {coprod1}';
    const filename = 'midnight 132f#m @prodbyapex @skye.mp3';
    const parsed = parseFilename(filename, { pattern });

    assert.equal(parsed.beatname, 'midnight');
    assert.equal(parsed.bpm, '132');
    assert.equal(parsed.key, 'f#m');
    assert.equal(parsed.yourname, '@prodbyapex');
    assert.equal(parsed.coprod1, '@skye');
    assert.equal(parsed.collaborator1, '@skye');
  });

  it('correctly identifies detune tokens (+/-*c, +/-*cents, *hz, *hertz)', () => {
    assert.equal(isDetuneToken('+50c'), true);
    assert.equal(isDetuneToken('-24cents'), true);
    assert.equal(isDetuneToken('452hz'), true);
    assert.equal(isDetuneToken('432hertz'), true);
    assert.equal(isDetuneToken('+10cents'), true);
    assert.equal(isDetuneToken('-5c'), true);
    assert.equal(isDetuneToken('440Hz'), true);
    assert.equal(isDetuneToken('&432hz'), true);
    assert.equal(isDetuneToken('50c'), true);
    assert.equal(isDetuneToken('+25'), true);

    // False negatives
    assert.equal(isDetuneToken('140bpm'), false);
    assert.equal(isDetuneToken('140'), false);
    assert.equal(isDetuneToken('f#m'), false);
    assert.equal(isDetuneToken('@apex'), false);
  });

  it('auto-detects pattern containing detune tokens', () => {
    const pattern1 = autoDetectPattern('EUPHORIA 140 d#m +50c @prodbyapex @skye.wav');
    assert.equal(pattern1, '{beatname} {bpm} {key} {detune} {yourname} {coprod1}');

    const pattern2 = autoDetectPattern('CHOPPA - 160 - E Minor - 452hz - METRO.mp3');
    assert.equal(pattern2, '{beatname} - {bpm} - {key} - {detune} - {yourname}');

    const pattern3 = autoDetectPattern('Vibe_130_Am_-24cents_Apex.wav');
    assert.equal(pattern3, '{beatname}_{bpm}_{key}_{detune}_{yourname}');
  });

  it('parses filenames with detune (+/-*c, +/-*cents, *hz) accurately', () => {
    const pattern = '{beatname} {bpm} {key} {detune} {yourname} {collaborator1}';

    // 1. +50c
    const p1 = parseFilename('EUPHORIA 140 d#m +50c APEX SKYE.wav', { pattern });
    assert.equal(p1.beatname, 'EUPHORIA');
    assert.equal(p1.bpm, '140');
    assert.equal(p1.key, 'd#m');
    assert.equal(p1.detune, '+50c');
    assert.equal(p1.yourname, 'APEX');
    assert.equal(p1.collaborator1, 'SKYE');

    // 2. -24cents
    const p2 = parseFilename('Night Drive 135 Am -24cents Apex.mp3', {
      pattern: '{beatname} {bpm} {key} {detune} {yourname}',
    });
    assert.equal(p2.beatname, 'Night Drive');
    assert.equal(p2.bpm, '135');
    assert.equal(p2.key, 'Am');
    assert.equal(p2.detune, '-24cents');
    assert.equal(p2.yourname, 'Apex');

    // 3. 452hz
    const p3 = parseFilename('Meditation 120 C 452hz Guru.wav', {
      pattern: '{beatname} {bpm} {key} {detune} {yourname}',
    });
    assert.equal(p3.beatname, 'Meditation');
    assert.equal(p3.bpm, '120');
    assert.equal(p3.key, 'C');
    assert.equal(p3.detune, '452hz');
    assert.equal(p3.yourname, 'Guru');
  });

  it('replaces {detune} and {tuning} in templates and tag arrays', () => {
    const template = '[FREE] {beatname} ({bpm} BPM / {key} / {detune}) - prod. {yourname}';
    const tags = {
      beatname: 'EUPHORIA',
      bpm: '140',
      key: 'd#m',
      detune: '+50c',
      yourname: 'APEX',
    };

    const rendered = applySmartTags(template, tags);
    assert.equal(rendered, '[FREE] EUPHORIA (140 BPM / d#m / +50c) - prod. APEX');

    const descTemplate = 'Tuning: {detune} ({tuning})\nKey: {key}';
    assert.equal(applySmartTags(descTemplate, tags), 'Tuning: +50c (+50c)\nKey: d#m');

    const tagArray = applySmartTagsToTags(['{beatname}', '{key}', '{detune}', '{bpm} bpm'], tags);
    assert.deepEqual(tagArray, ['EUPHORIA', 'd#m', '+50c', '140 bpm']);
  });

  it('supports {coprod1}, {coprod2}, and maintains backwards compatibility for {collaborator1}, {collab1}', () => {
    const pattern = '{beatname} {bpm} {yourname} {coprod1} {coprod2}';
    const parsed = parseFilename('HYPERPOP 150 APEX SKYE BLAZE.wav', { pattern });

    assert.equal(parsed.coprod1, 'SKYE');
    assert.equal(parsed.coprod2, 'BLAZE');
    assert.equal(parsed.collaborator1, 'SKYE');
    assert.equal(parsed.collaborator2, 'BLAZE');
    assert.equal(parsed.coprods, 'SKYE x BLAZE');
    assert.equal(parsed.collaborators, 'SKYE x BLAZE');

    // Test template application with both new coprod tags and legacy collaborator tags
    const templateNew = '[FREE] {beatname} - prod. {yourname} x {coprod1} & {coprod2}';
    assert.equal(applySmartTags(templateNew, parsed), '[FREE] HYPERPOP - prod. APEX x SKYE & BLAZE');

    const templateLegacy = '[FREE] {beatname} - prod. {yourname} x {collaborator1} & {collaborator2}';
    assert.equal(applySmartTags(templateLegacy, parsed), '[FREE] HYPERPOP - prod. APEX x SKYE & BLAZE');

    const templateShortCollab = 'Collab: {collab1} x {collab2}';
    assert.equal(applySmartTags(templateShortCollab, parsed), 'Collab: SKYE x BLAZE');

    const tagArray = applySmartTagsToTags(['{coprod1}', '{collaborator2}', '{coprods}'], parsed);
    assert.deepEqual(tagArray, ['SKYE', 'BLAZE', 'SKYE x BLAZE']);
  });
});
