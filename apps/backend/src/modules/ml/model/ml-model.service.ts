import { MLModel, IMLModel } from './ml-model.model';
import { StandardScaler } from './standard-scaler';
import { KMeans, KMeansResult, matchCentroidsToArchetypes } from './kmeans';
import {
  ARCHETYPE_CENTERS,
  generateBootstrapProfiles,
  CLUSTER_STYLE_NAMES,
  vectorToArray,
} from './synthetic-dataset';
import { PlayerFeatureVector } from '../../match/match.model';

type ActiveMLModel = {
  kmeans: KMeans;
  scaler: StandardScaler;
  meta: IMLModel;
};

export class MLModelService {
  private static cachedModel: ActiveMLModel | null = null;
  private static loadingPromise: Promise<ActiveMLModel> | null = null;

  /**
   * Đọc nhãn cụm từ meta.clusterLabels (hỗ trợ cả Mongoose Map lẫn plain object)
   */
  public static resolveClusterLabel(
    clusterLabels: Map<string, string> | Record<string, string> | undefined,
    clusterId: number
  ): string {
    const key = clusterId.toString();
    const mappedLabel =
      clusterLabels instanceof Map
        ? clusterLabels.get(key)
        : clusterLabels?.[key];
    return mappedLabel || CLUSTER_STYLE_NAMES[clusterId] || `Phong cách ${clusterId + 1}`;
  }

  /**
   * Lấy mô hình đang hoạt động (Active Model).
   * Dùng loadingPromise để chống race condition khi nhiều request cold-start cùng lúc.
   */
  public static async getActiveModel(): Promise<ActiveMLModel> {
    if (this.cachedModel) {
      return this.cachedModel;
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async (): Promise<ActiveMLModel> => {
      let activeDoc: IMLModel | null = (await MLModel.findOne({ isCurrentActive: true }).sort({ createdAt: -1 })) as unknown as IMLModel | null;

      if (!activeDoc) {
        console.log('🤖 [MLModelService] Chưa tìm thấy mô hình trong CSDL, bắt đầu khởi tạo mô hình Bootstrap...');
        activeDoc = await this.trainBootstrapModel();
      }

      if (!activeDoc) {
        throw new Error('Không thể nạp hoặc khởi tạo mô hình ML');
      }

      const scaler = new StandardScaler(activeDoc.scaler);
      const kmeans = new KMeans(activeDoc.k);
      kmeans.centroids = activeDoc.centroids;
      kmeans.inertia = activeDoc.inertia;

      const loadedModel: ActiveMLModel = {
        kmeans,
        scaler,
        meta: activeDoc,
      };

      this.cachedModel = loadedModel;
      return loadedModel;
    })().finally(() => {
      this.loadingPromise = null;
    });

    return this.loadingPromise;
  }

  /**
   * Huấn luyện mô hình từ tập mẫu Bootstrap Cold-Start
   */
  public static async trainBootstrapModel(): Promise<IMLModel> {
    const rawData = generateBootstrapProfiles();
    const scaler = new StandardScaler();
    const scaledData = scaler.fitTransform(rawData);

    const k = ARCHETYPE_CENTERS.length;
    const kmeans = new KMeans(k);
    kmeans.fit(scaledData);

    const labels = scaledData.map((row) => kmeans.predict(row).clusterId);
    const silhouette = KMeans.computeSilhouetteScore(scaledData, labels, k);

    // Ánh xạ hậu nghiệm 1-1 centroid đã học -> archetype chuẩn trong không gian đã chuẩn hóa
    const scaledArchetypes = ARCHETYPE_CENTERS.map((center) => scaler.transformSingle(center));
    const archetypeMapping = matchCentroidsToArchetypes(kmeans.centroids, scaledArchetypes);

    // Vô hiệu hóa các model active cũ
    await MLModel.updateMany({ isCurrentActive: true }, { $set: { isCurrentActive: false } });

    const clusterLabelsMap: Record<string, string> = {};
    for (let c = 0; c < k; c++) {
      const archetypeIdx = archetypeMapping[c];
      clusterLabelsMap[c.toString()] = CLUSTER_STYLE_NAMES[archetypeIdx] || `Phong cách nhóm ${c + 1}`;
    }

    const newModel = await MLModel.create({
      modelVersion: `kmeans-v1-${Date.now()}`,
      algorithm: 'KMEANS',
      k,
      centroids: kmeans.centroids,
      scaler: scaler.toJSON(),
      silhouetteScore: silhouette,
      inertia: kmeans.inertia,
      clusterLabels: clusterLabelsMap,
      trainingSamplesCount: rawData.length,
      isCurrentActive: true,
      trainedAt: new Date(),
    });

    console.log(`✅ [MLModelService] Huấn luyện thành công mô hình ${newModel.modelVersion} (Silhouette: ${silhouette})`);
    return newModel as unknown as IMLModel;
  }

  /**
   * Phân loại phong cách thi đấu cho vector đặc trưng của kỳ thủ
   */
  public static async predictPlayerStyle(featureVector: PlayerFeatureVector): Promise<KMeansResult & { clusterLabel: string }> {
    const active = await this.getActiveModel();
    const rawArray = vectorToArray(featureVector);
    const scaledVector = active.scaler.transformSingle(rawArray);
    const prediction = active.kmeans.predict(scaledVector);

    const clusterLabel = this.resolveClusterLabel(active.meta.clusterLabels, prediction.clusterId);

    return {
      ...prediction,
      clusterLabel,
    };
  }
}
