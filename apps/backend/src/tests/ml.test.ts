import test from 'node:test';
import assert from 'node:assert/strict';
import { StandardScaler } from '../modules/ml/model/standard-scaler';
import { KMeans, matchCentroidsToArchetypes } from '../modules/ml/model/kmeans';
import {
  ARCHETYPE_CENTERS,
  CLUSTER_STYLE_NAMES,
  generateBootstrapProfiles,
} from '../modules/ml/model/synthetic-dataset';
import { WeaknessAnalyzer } from '../modules/ml/profile/weakness-analyzer';

test('StandardScaler normalizes features to zero mean and handles constant columns', () => {
  const data = [
    [10, 5],
    [20, 5],
    [30, 5],
  ];
  const scaler = new StandardScaler();
  const scaled = scaler.fitTransform(data);

  assert.equal(scaler.means[0], 20);
  assert.ok(Math.abs(scaled[1][0]) < 1e-9);
  // Constant column should not produce NaN or Infinity
  assert.ok(Number.isFinite(scaled[0][1]));

  const restored = new StandardScaler(scaler.toJSON());
  assert.deepEqual(restored.transformSingle([20, 5]), scaled[1]);
});

test('KMeans separates well-formed clusters and yields positive Silhouette score', () => {
  const data = [
    [0, 0], [0.1, -0.1], [-0.1, 0.2], [0.2, 0.1],
    [10, 10], [10.2, 9.8], [9.9, 10.1], [10.1, 10.2],
  ];
  const kmeans = new KMeans(2, 50);
  kmeans.fit(data);

  const labels = data.map((row) => kmeans.predict(row).clusterId);
  assert.equal(labels[0], labels[1]);
  assert.equal(labels[4], labels[5]);
  assert.notEqual(labels[0], labels[4]);

  const silhouette = KMeans.computeSilhouetteScore(data, labels, 2);
  assert.ok(silhouette > 0.8, `Expected silhouette > 0.8, got ${silhouette}`);

  const pred = kmeans.predict([0.05, 0.05]);
  assert.ok(pred.similarityScore >= 10 && pred.similarityScore <= 99);
});

test('KMeans throws when sample count is smaller than k', () => {
  const kmeans = new KMeans(4);
  assert.throws(() => kmeans.fit([[1, 2], [3, 4]]));
});

test('WeaknessAnalyzer identifies endgame weakness and flags time pressure', () => {
  const result = WeaknessAnalyzer.analyzeWeakness({
    openingCpl: 18,
    middlegameCpl: 25,
    endgameCpl: 90,
    openingBlunderRate: 0.02,
    middlegameBlunderRate: 0.05,
    endgameBlunderRate: 0.28,
    timePressureBlunderRate: 0.3,
    averageThinkingTimeMs: 4500,
  });

  assert.equal(result.weakestPhase, 'ENDGAME');
  assert.ok(result.phaseScores.opening > result.phaseScores.endgame);
  assert.ok(result.weaknesses.some((w) => w.includes('30 giây')));
});

test('WeaknessAnalyzer handles unanalyzed zero vector gracefully', () => {
  const result = WeaknessAnalyzer.analyzeWeakness({
    openingCpl: 0,
    middlegameCpl: 0,
    endgameCpl: 0,
    openingBlunderRate: 0,
    middlegameBlunderRate: 0,
    endgameBlunderRate: 0,
    timePressureBlunderRate: 0,
    averageThinkingTimeMs: 0,
  });

  assert.equal(result.phaseScores.opening, 65);
  assert.equal(result.phaseScores.middlegame, 60);
  assert.equal(result.phaseScores.endgame, 55);
});

test('matchCentroidsToArchetypes consistently maps all 4 archetypes to semantic labels across fits', () => {
  const expectedLabels = [
    CLUSTER_STYLE_NAMES[0],
    CLUSTER_STYLE_NAMES[1],
    CLUSTER_STYLE_NAMES[2],
    CLUSTER_STYLE_NAMES[3],
  ];

  for (let run = 0; run < 15; run++) {
    const rawData = generateBootstrapProfiles();
    const scaler = new StandardScaler();
    const scaledData = scaler.fitTransform(rawData);

    const kmeans = new KMeans(ARCHETYPE_CENTERS.length, 100);
    kmeans.fit(scaledData);

    const scaledArchetypes = ARCHETYPE_CENTERS.map((center) => scaler.transformSingle(center));
    const mapping = matchCentroidsToArchetypes(kmeans.centroids, scaledArchetypes);

    // Ánh xạ phải là song ánh 1-1 trên {0, 1, 2, 3}
    assert.deepEqual([...mapping].sort((a, b) => a - b), [0, 1, 2, 3]);

    for (let archetypeIdx = 0; archetypeIdx < ARCHETYPE_CENTERS.length; archetypeIdx++) {
      const pred = kmeans.predict(scaledArchetypes[archetypeIdx]);
      const predictedLabel = CLUSTER_STYLE_NAMES[mapping[pred.clusterId]];
      assert.equal(
        predictedLabel,
        expectedLabels[archetypeIdx],
        `Run ${run}: archetype ${archetypeIdx} mapped to "${predictedLabel}" instead of "${expectedLabels[archetypeIdx]}"`
      );
    }
  }
});
