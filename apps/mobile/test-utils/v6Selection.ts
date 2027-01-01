// Pin tests of retired raster and topology behavior to the bundle they exercise.
// No local selector mutation or V7A/legacy policy mixing.
jest.mock('../ml/bayaActiveModel.json',()=>({
  id:'v6-final',profile:'ocr_validity_snn_ssim_spatial_topology',classCount:60,
  logicalInputs:[{shape:[1,3,160,160]}],sha256:{},model:'v6-final/test',
}));
jest.mock('../ml/bayaBundle',()=>({
  labels:jest.requireActual('../public/assets/models/baybayin/v6-final/labels.json'),
  preprocessing:jest.requireActual('../public/assets/models/baybayin/v6-final/preprocessing.json'),
  reference_embeddings:jest.requireActual('../public/assets/models/baybayin/v6-final/reference_embeddings.json'),
  similarity_policy:jest.requireActual('../public/assets/models/baybayin/v6-final/similarity_policy.json'),
}));
